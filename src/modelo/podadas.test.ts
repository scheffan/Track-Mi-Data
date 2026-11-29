import { describe, expect, it } from "vitest";
import { cargarCatalogo } from "./catalogo";
import { construirArbol, ID_TRONCO_SECO, idGrupoSeco } from "./arbol";
import { calcularVista, SIN_FILTROS } from "./vista";
import { accionBajaEnviada, accionReclamoEnviado, confirmarBorrado, estadoBaja, estadoBorrado, estaPodada, verificarAcciones } from "./poda";
import { armarMiArbol, type MiArbolGuardado } from "./miArbol";
import { armarRespaldo, informeCsv, leerRespaldo, unirRespaldo } from "./respaldo";
import { AgrupadorRemitentes, type Remitente } from "../escaneo/clasificador";
import { BASE_SECO, disponer } from "../escena/disposicion";

const rem = (cambios: Partial<Remitente>): Remitente => ({
  dominio: "tienda.com",
  nombres: ["Tienda"],
  mensajes: 4,
  primero: "2024-01-01",
  ultimo: "2026-11-19",
  tipos: { newsletter: 4 },
  enlacesBaja: ["https://tienda.com/baja"],
  esSpam: false,
  unClic: true,
  ultimoPublicidad: "2026-11-19",
  ultimaSuscripcion: null,
  ...cambios,
});

const baja = accionBajaEnviada("h1", "2026-11-20"); // vence el 22/11

describe("Verificación por publicidad", () => {
  it("un recibo después del plazo NO cuenta como que siguió escribiendo", () => {
    const [a] = verificarAcciones([baja], () => rem({ ultimo: "2026-11-27", ultimoPublicidad: "2026-11-19" }), "2026-11-28", "2026-11-28");
    expect(a.estado).toBe("resuelto");
    expect(a.respuesta).toMatch(/Sin publicidad desde el 20\/11/);
  });

  it("publicidad después del plazo: no cumplió", () => {
    const [a] = verificarAcciones([baja], () => rem({ ultimoPublicidad: "2026-11-25" }), "2026-11-28", "2026-11-28");
    expect(a).toMatchObject({ estado: "vencido", motivo: "sigue_escribiendo" });
  });

  it("un mail de alta después de la baja: te volviste a suscribir (aunque no haya pasado el plazo)", () => {
    const [a] = verificarAcciones([baja], () => rem({ ultimaSuscripcion: "2026-11-21" }), "2026-11-21", "2026-11-21");
    expect(a).toMatchObject({ estado: "vencido", motivo: "resuscripcion" });
  });

  it("el clasificador separa publicidad, recibos y altas", () => {
    const g = new AgrupadorRemitentes();
    const m = (asunto: string, fecha: string, esLista: boolean) =>
      g.agregar({ de: "news@tienda.com", nombre: "Tienda", dominio: "tienda.com", asunto, fecha, esLista, enlacesBaja: [], bajaUnClic: false, etiquetas: [] });
    m("Ofertas de la semana", "2026-11-10", true);
    m("Tu pedido fue enviado", "2026-11-25", true);
    m("¡Bienvenido a nuestro newsletter!", "2026-11-26", true);
    const [r] = g.resultado();
    expect(r.ultimoPublicidad).toBe("2026-11-26");
    expect(r.ultimaSuscripcion).toBe("2026-11-26");
    expect(r.ultimo).toBe("2026-11-26");
  });
});

describe("Estado por empresa", () => {
  it("solo cuenta la baja más reciente: una nueva baja vuelve a podar", () => {
    const vieja = { ...accionBajaEnviada("h1", "2026-11-01"), estado: "vencido" as const, motivo: "resuscripcion" as const };
    expect(estadoBaja([vieja]).tipo).toBe("resuscripcion");
    expect(estaPodada(estadoBaja([vieja]))).toBe(false);
    const nueva = accionBajaEnviada("h1", "2026-11-20");
    expect(estadoBaja([vieja, nueva])).toMatchObject({ tipo: "esperando", fecha: "2026-11-20" });
  });

  it("el borrado confirmado se registra sobre la carta enviada", () => {
    const plantilla = { id: "p", jurisdiccion: "AR_25326", tipo_accion: "reclamo_supresion", plazo_respuesta_dias: 5, tipo_plazo: "habiles", referencias_legales: [], asunto: "", cuerpo: "", campos: [] } as never;
    const carta = accionReclamoEnviado("h1", plantilla, "2026-11-20");
    expect(estadoBorrado([carta]).tipo).toBe("enviado");
    expect(estadoBorrado(confirmarBorrado([carta], new Set(["h1"]), "2026-11-25")).tipo).toBe("confirmado");
  });
});

describe("Ramas podadas", () => {
  const guardado: MiArbolGuardado = {
    version: 1,
    email: "yo@gmail.com",
    fecha: "2026-11-28",
    descartadas: [],
    remitentes: [rem({}), rem({ dominio: "otra.com", nombres: ["Otra"] })],
    acciones: [accionBajaEnviada("h-correo-tienda-com", "2026-11-20")],
  };

  it("la desuscripta pasa al árbol seco, en su categoría, con sus hojas", () => {
    const { catalogo, datos } = armarMiArbol(guardado, cargarCatalogo(), "2026-11-28");
    const arbol = construirArbol(catalogo, datos, "2026-11-28");
    const tienda = arbol.nodos.find((n) => n.id === "tienda-com")!;
    expect(tienda).toMatchObject({ podada: true, grupo: idGrupoSeco(tienda.categoria!) });
    expect(tienda.baja.tipo).toBe("verificada");
    expect(tienda.borrado.tipo).toBe("ninguno");
    expect(arbol.nodos.filter((n) => n.nivel === "hoja" && n.entidad_id === "tienda-com").every((h) => h.podada)).toBe(true);
    expect(arbol.nodos.find((n) => n.id === "otra-com")!.podada).toBe(false);
    expect(arbol.aristas.some((a) => a.desde === ID_TRONCO_SECO && a.hasta === tienda.grupo)).toBe(true);
    // El árbol seco va al costado, con su propia base.
    const vista = calcularVista(arbol, null, SIN_FILTROS);
    const pos = disponer(vista.arbol);
    expect(pos.get(ID_TRONCO_SECO)![0]).toBe(BASE_SECO[0]);
    expect(Math.hypot(pos.get("tienda-com")![0] - BASE_SECO[0], pos.get("tienda-com")![2] - BASE_SECO[2])).toBeLessThan(8);
    // Ver solo un árbol esconde el otro.
    expect(calcularVista(arbol, null, SIN_FILTROS, "vivo").arbol.nodos.some((n) => n.podada)).toBe(false);
    expect(calcularVista(arbol, null, SIN_FILTROS, "podadas").arbol.nodos.some((n) => n.nivel === "rama" && !n.podada)).toBe(false);
    expect(calcularVista(arbol, null, { ...SIN_FILTROS, podadasConDatos: true }).coincidencias.map((r) => r.id)).toEqual(["tienda-com"]);
  });

  it("si te vuelve a mandar publicidad, vuelve al árbol", () => {
    const g = { ...guardado, remitentes: [rem({ ultimoPublicidad: "2026-11-26" })] };
    const { catalogo, datos } = armarMiArbol(g, cargarCatalogo(), "2026-11-28");
    const tienda = construirArbol(catalogo, datos, "2026-11-28").nodos.find((n) => n.id === "tienda-com")!;
    expect(tienda.podada).toBe(false);
    expect(tienda.estado).toBe("vencido");
  });
});

describe("Respaldo e informe", () => {
  const arbol: MiArbolGuardado = {
    version: 1, email: "yo@gmail.com", fecha: "2026-11-28", descartadas: ["a"], remitentes: [rem({})],
    acciones: [accionBajaEnviada("h1", "2026-11-20")],
  };

  it("el respaldo se exporta y se vuelve a leer igual", () => {
    const r = leerRespaldo(JSON.stringify(armarRespaldo(arbol, "2026-11-29")));
    expect(r).toEqual({ ok: true, arbol });
    expect(leerRespaldo("{}").ok).toBe(false);
    expect(leerRespaldo("no es json").ok).toBe(false);
  });

  it("importar no pierde pedidos de ninguno de los dos lados", () => {
    const otro = { ...arbol, fecha: "2026-11-01", descartadas: ["b"], acciones: [accionBajaEnviada("h2", "2026-10-01")] };
    const u = unirRespaldo(arbol, otro);
    expect(u.acciones.map((a) => a.hallazgo_id).sort()).toEqual(["h1", "h2"]);
    expect(u.descartadas.sort()).toEqual(["a", "b"]);
    expect(u.fecha).toBe("2026-11-28");
  });

  it("el informe CSV tiene una fila por empresa con pedidos", () => {
    const csv = informeCsv(
      [
        { empresa: "Tienda, SA", dominio: "tienda.com", acciones: [accionBajaEnviada("h1", "2026-11-20")] },
        { empresa: "Sin nada", dominio: "x.com", acciones: [] },
      ],
      "yo@gmail.com",
      "2026-11-29",
    );
    const lineas = csv.trim().split("\r\n");
    expect(lineas).toHaveLength(3);
    expect(lineas[2]).toContain('"Tienda, SA",tienda.com,20/11/2026,Esperando (48 h)');
  });
});
