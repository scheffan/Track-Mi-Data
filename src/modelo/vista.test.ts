import { describe, expect, it } from "vitest";
import { cargarCatalogo, cargarDatasetFicticio } from "./catalogo";
import { construirArbol } from "./arbol";
import { calcularVista, SIN_FILTROS } from "./vista";
import { nivel, puntaje } from "./prioridad";
import { armarMiArbol, type MiArbolGuardado } from "./miArbol";
import { clasificarMensaje, AgrupadorRemitentes, categoriaDeducida, type Remitente } from "../escaneo/clasificador";
import { disponer } from "../escena/disposicion";

const catalogoDemo = cargarCatalogo(true);
const demo = construirArbol(catalogoDemo, cargarDatasetFicticio(), "2026-11-28");

/** Un correo grande inventado: muchas suscripciones, algunas cuentas y procesos laborales. */
function correoGrande(n: number): MiArbolGuardado {
  const remitentes: Remitente[] = Array.from({ length: n }, (_, i) => ({
    dominio: `empresa${i}.com`,
    nombres: [`Empresa ${i}`],
    mensajes: 5,
    primero: "2019-01-01",
    ultimo: i % 3 === 0 ? "2021-01-01" : "2026-11-01",
    tipos: i % 10 === 0 ? { laboral: 2 } : i % 4 === 0 ? { bienvenida: 1, compra: 2 } : { newsletter: 5 },
    enlacesBaja: [],
    esSpam: false,
  }));
  return { version: 1, email: "yo@gmail.com", fecha: "2026-11-28", remitentes, descartadas: [], acciones: [] };
}

describe("Ramas gruesas por categoría", () => {
  it("agrupa las empresas en ramas gruesas colgadas de internet", () => {
    const grupos = demo.nodos.filter((n) => n.nivel === "grupo");
    expect(grupos.map((g) => g.id)).toContain("grupo:broker");
    const brokers = grupos.find((g) => g.id === "grupo:broker")!;
    expect(brokers.ramas).toContain("spokeo");
  });
});

describe("Vista: abrir, cerrar y filtrar", () => {
  it("con pocas empresas, todo arranca abierto", () => {
    const v = calcularVista(demo, null, SIN_FILTROS);
    expect(v.arbol.nodos.some((n) => n.id === "spokeo")).toBe(true);
  });

  it("con muchas empresas, las ramas gruesas arrancan cerradas", () => {
    const { catalogo, datos } = armarMiArbol(correoGrande(170), cargarCatalogo());
    const arbol = construirArbol(catalogo, datos, "2026-11-28");
    const v = calcularVista(arbol, null, SIN_FILTROS);
    expect(v.arbol.nodos.filter((n) => n.nivel === "rama")).toHaveLength(0);
    expect(v.arbol.nodos.filter((n) => n.nivel === "grupo").length).toBeGreaterThan(0);
    expect(v.coincidencias).toHaveLength(170);
  });

  it("abrir una rama gruesa muestra solo sus empresas", () => {
    const v = calcularVista(demo, new Set(["grupo:broker"]), SIN_FILTROS);
    const ramas = v.arbol.nodos.filter((n) => n.nivel === "rama");
    expect(ramas.every((r) => r.grupo === "grupo:broker")).toBe(true);
  });

  it("filtra por estado y abre solas las ramas gruesas con resultados", () => {
    const v = calcularVista(demo, new Set(), { ...SIN_FILTROS, estados: ["retenido"] });
    const ramas = v.arbol.nodos.filter((n) => n.nivel === "rama");
    expect(ramas.length).toBeGreaterThan(0);
    expect(ramas.every((r) => r.estado === "retenido")).toBe(true);
  });

  it("busca sin importar mayúsculas ni acentos", () => {
    const v = calcularVista(demo, null, { ...SIN_FILTROS, busqueda: "nacion" });
    expect(v.coincidencias.map((r) => r.id)).toEqual(["banco-nacion"]);
  });

  it("filtra por datos biométricos", () => {
    const v = calcularVista(demo, null, { ...SIN_FILTROS, familias: ["biometrico"] });
    expect(v.coincidencias.map((r) => r.id).sort()).toEqual(["app-retratos-demo", "gimnasio-demo"]);
    expect(v.arbol.nodos.filter((n) => n.nivel === "hoja").every((h) => h.familia === "biometrico")).toBe(true);
  });

  it("ordena por prioridad: lo biométrico y lo filtrado arriba", () => {
    const v = calcularVista(demo, null, SIN_FILTROS);
    expect(["app-retratos-demo", "gimnasio-demo"]).toContain(v.coincidencias[0].id);
  });
});

describe("Prioridad", () => {
  it("una cuenta con huella pesa más que un newsletter", () => {
    const base = { id: "h", identificador_id: "i", entidad_id: "e", fuente_deteccion: "correo" as const, fecha_deteccion: "2026-11-28", confianza: "alta" as const };
    const huella = puntaje([{ ...base, origen: "consentido", datos_expuestos: ["huella", "nombre"], relaciones: ["cuenta"] }], "2026-11-28");
    const newsletter = puntaje([{ ...base, origen: "consentido", datos_expuestos: ["email"], relaciones: ["suscripcion"] }], "2026-11-28");
    expect(huella).toBeGreaterThan(newsletter);
    expect(nivel(newsletter)).toBe("baja");
  });

  it("una cuenta abandonada hace años sube de prioridad", () => {
    const base = { id: "h", identificador_id: "i", entidad_id: "e", fuente_deteccion: "correo" as const, fecha_deteccion: "2026-11-28", confianza: "alta" as const, origen: "consentido" as const, datos_expuestos: ["email" as const] };
    expect(puntaje([{ ...base, ultima_actividad: "2020-01-01" }], "2026-11-28")).toBeGreaterThan(
      puntaje([{ ...base, ultima_actividad: "2026-11-01" }], "2026-11-28"),
    );
  });
});

describe("Laboral", () => {
  it("reconoce procesos de selección por el asunto", () => {
    expect(clasificarMensaje("Your application to EPAM", false)).toContain("laboral");
    expect(clasificarMensaje("Coordinemos tu entrevista", false)).toContain("laboral");
  });

  it("reconoce remitentes de selección aunque el asunto no lo diga", () => {
    const a = new AgrupadorRemitentes();
    a.agregar({ de: "careers@epam.com", nombre: "EPAM Join", dominio: "epam.com", asunto: "Hola", fecha: null, enlacesBaja: [], esLista: false, etiquetas: [] });
    const r = a.resultado()[0];
    expect(r.tipos.laboral).toBe(1);
    expect(categoriaDeducida(r)).toBe("laboral");
  });
});

describe("Escala", () => {
  it("con 170 empresas abiertas, las ramas no se pisan", () => {
    const { catalogo, datos } = armarMiArbol(correoGrande(170), cargarCatalogo());
    const arbol = construirArbol(catalogo, datos, "2026-11-28");
    const todos = new Set(arbol.nodos.filter((n) => n.nivel === "grupo").map((g) => g.id));
    const v = calcularVista(arbol, todos, SIN_FILTROS);
    const pos = disponer(v.arbol);
    const ramas = v.arbol.nodos.filter((n) => n.nivel === "rama").map((n) => pos.get(n.id)!);
    expect(ramas).toHaveLength(170);
    let minimo = Infinity;
    for (let i = 0; i < ramas.length; i++) {
      for (let j = i + 1; j < ramas.length; j++) {
        minimo = Math.min(minimo, Math.hypot(ramas[i][0] - ramas[j][0], ramas[i][1] - ramas[j][1], ramas[i][2] - ramas[j][2]));
      }
    }
    expect(minimo).toBeGreaterThan(0.9);
  });
});
