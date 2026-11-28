import { describe, expect, it } from "vitest";
import { cargarCatalogo, cargarDatasetFicticio } from "./catalogo";
import { Accion, Flujo, Jurisdiccion, VariablePlantilla } from "./esquemas";
import { verificarIntegridad } from "./integridad";
import { calcularVencimiento, generarCarta, variablesUsadas } from "./plantillas";
import { construirArbol, ID_NUCLEO } from "./arbol";

const catalogoReal = cargarCatalogo();
const catalogoDemo = cargarCatalogo(true);
const datos = cargarDatasetFicticio();

describe("Catálogo", () => {
  it("tiene 20 entidades reales que respetan el contrato", () => {
    expect(catalogoReal.entidades).toHaveLength(20);
  });

  it("cubre las categorías pedidas: brokers, redes, cuentas viejas y artículos", () => {
    const categorias = new Set(catalogoReal.entidades.map((e) => e.categoria));
    for (const c of ["broker", "red_social", "cuenta_vieja", "articulo"] as const) {
      expect(categorias).toContain(c);
    }
  });

  it("marca como no verificadas las entidades cargadas a mano hasta revisarlas", () => {
    expect(catalogoReal.entidades.every((e) => e.verificado === false)).toBe(true);
  });
});

describe("Plantillas legales", () => {
  it("hay una plantilla por cada jurisdicción soportada", () => {
    const cubiertas = new Set(catalogoReal.plantillas.map((p) => p.jurisdiccion));
    expect([...cubiertas].sort()).toEqual([...Jurisdiccion.options].sort());
  });

  it("solo usan variables permitidas y todas las requeridas aparecen en el texto", () => {
    for (const p of catalogoReal.plantillas) {
      const usadas = variablesUsadas(p);
      for (const v of usadas) expect(VariablePlantilla.options).toContain(v);
      for (const v of p.variables_requeridas) expect(usadas).toContain(v);
    }
  });

  it("completa la carta y no deja huecos cuando están todos los datos", () => {
    const p = catalogoReal.plantillas.find((x) => x.id === "ar-25326-supresion")!;
    const carta = generarCarta(p, {
      empresa: "Tienda Ficticia",
      nombre: "Ana Ejemplo",
      email: "ana.ejemplo@example.com",
      datos_expuestos: "nombre, email y dirección",
      fecha: "28/11/2026",
    });
    expect(carta.faltantes).toEqual([]);
    expect(carta.cuerpo).not.toMatch(/\{\{/);
    expect(carta.cuerpo).toContain("Ana Ejemplo");
  });

  it("avisa qué datos faltan", () => {
    const p = catalogoReal.plantillas[0];
    const carta = generarCarta(p, { nombre: "Ana Ejemplo" });
    expect(carta.faltantes).toContain("email");
    expect(carta.cuerpo).toContain("{{email}}");
  });
});

describe("Vencimientos", () => {
  it("cuenta 5 días hábiles salteando el fin de semana (Ley 25.326)", () => {
    expect(calcularVencimiento("2026-11-24", 5, "habiles")).toBe("2026-12-01");
  });

  it("cuenta 45 días corridos (CCPA)", () => {
    expect(calcularVencimiento("2026-11-21", 45, "corridos")).toBe("2027-01-05");
  });
});

describe("Datos del usuario", () => {
  it("el dataset ficticio respeta el contrato y no tiene referencias rotas", () => {
    expect(verificarIntegridad(catalogoDemo, datos)).toEqual([]);
  });

  it("detecta una referencia rota", () => {
    const roto = { ...datos, hallazgos: [{ ...datos.hallazgos[0], entidad_id: "no-existe" }] };
    expect(verificarIntegridad(catalogoDemo, roto)).toContain(
      `hallazgo ${datos.hallazgos[0].id}: entidad inexistente no-existe`,
    );
  });

  it("rechaza un flujo confirmado sin evidencia", () => {
    const r = Flujo.safeParse({
      id: "f-x",
      entidad_origen_id: "a",
      entidad_destino_id: "b",
      certeza: "confirmado",
    });
    expect(r.success).toBe(false);
  });

  it("rechaza una acción enviada sin fecha de envío", () => {
    const r = Accion.safeParse({
      id: "a-x",
      hallazgo_id: "h-x",
      tipo: "cierre_cuenta",
      jurisdiccion: null,
      plantilla_id: null,
      estado: "enviado",
      fecha_envio: null,
      vence_el: null,
    });
    expect(r.success).toBe(false);
  });
});

describe("Árbol", () => {
  const arbol = construirArbol(catalogoDemo, datos);
  const nodo = (id: string) => arbol.nodos.find((n) => n.id === id)!;

  it("ubica cada entidad en su nivel", () => {
    expect(nodo("mercadopago").nivel).toBe("raiz");
    expect(nodo("broker-demo").nivel).toBe("tronco");
    expect(nodo("spokeo").nivel).toBe("hoja");
    expect(nodo("google-busqueda").nivel).toBe("hoja");
  });

  it("pinta el estado según las acciones", () => {
    expect(nodo("whitepages").estado).toBe("resuelto");
    expect(nodo("whitepages").cae).toBe(true);
    expect(nodo("spokeo").estado).toBe("en_proceso");
    expect(nodo("mylife").estado).toBe("vencido");
    expect(nodo("arca").estado).toBe("retenido");
    expect(nodo("foro-retro").estado).toBe("en_proceso");
    expect(nodo("beenverified").estado).toBe("sin_accion");
  });

  it("dibuja el camino probable tienda → broker → hoja", () => {
    const ids = arbol.aristas.map((a) => a.id);
    expect(ids).toContain("tienda-ficticia->broker-demo");
    expect(ids).toContain("broker-demo->spokeo");
  });

  it("todos los nodos se alcanzan desde 'vos'", () => {
    const alcanzados = new Set([ID_NUCLEO]);
    let cambio = true;
    while (cambio) {
      cambio = false;
      for (const a of arbol.aristas) {
        if (alcanzados.has(a.desde) && !alcanzados.has(a.hasta)) {
          alcanzados.add(a.hasta);
          cambio = true;
        }
      }
    }
    expect(alcanzados.size).toBe(arbol.nodos.length);
  });
});
