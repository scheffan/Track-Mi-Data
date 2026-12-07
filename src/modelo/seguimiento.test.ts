import { describe, expect, it } from "vitest";
import { cambiosEntre, filasSeguimiento, fotografiar, queFalta, resumir } from "./seguimiento";
import type { Nodo } from "./arbol";

const rama = (id: string, baja: Nodo["baja"], borrado: Nodo["borrado"]): Nodo =>
  ({ id, etiqueta: id, nivel: "rama", podada: baja.tipo === "esperando" || baja.tipo === "verificada", baja, borrado, prioridad: 0 }) as Nodo;

describe("Qué falta con cada empresa", () => {
  it("cortar los mails no alcanza: si no pediste el borrado, falta pedirlo", () => {
    expect(queFalta({ tipo: "verificada", fecha: "2026-11-29", detalle: "" }, { tipo: "ninguno" })).toBe("pedir_borrado");
  });
  it("prioriza lo urgente: respuesta, rebote, vencido, volvió a escribir", () => {
    expect(queFalta({ tipo: "ninguna" }, { tipo: "respondio", fecha: "x", cuando: "y", posible: false })).toBe("revisar_respuesta");
    expect(queFalta({ tipo: "ninguna" }, { tipo: "rebotado", fecha: "x", para: "a@b.c" })).toBe("otra_direccion");
    expect(queFalta({ tipo: "ninguna" }, { tipo: "vencido", fecha: "x" })).toBe("denunciar");
    expect(queFalta({ tipo: "sigue_escribiendo", fecha: "x", detalle: "" }, { tipo: "ninguno" })).toBe("reintentar_baja");
    expect(queFalta({ tipo: "ninguna" }, { tipo: "confirmado", fecha: "x" })).toBe("nada");
  });
});

describe("Tabla y resumen", () => {
  const ramas = [
    rama("allin", { tipo: "verificada", fecha: "2026-11-29", detalle: "" }, { tipo: "ninguno" }),
    rama("arena", { tipo: "esperando", fecha: "2026-12-07", vence: "2026-12-09" }, { tipo: "ninguno" }),
    rama("shein", { tipo: "ninguna" }, { tipo: "enviado", fecha: "2026-11-29", vence: "2026-12-06" }),
    rama("nada", { tipo: "ninguna" }, { tipo: "ninguno" }),
  ];
  it("solo lista empresas con algún pedido y agrupa por qué falta", () => {
    const f = filasSeguimiento(ramas);
    expect(f.map((x) => x.id)).toEqual(["allin", "arena", "shein"]);
    expect(f.find((x) => x.id === "arena")!.grupo).toBe("esperando"); // espera la baja antes de insistir
    expect(resumir(f)).toMatchObject({ bajas: { verificadas: 1, esperando: 1, volvieron: 0 }, borrados: { enviados: 1, sinPedir: 2 }, falta: 1 });
  });

  it("cuenta qué cambió entre dos escaneos", () => {
    const antes = fotografiar(ramas);
    const despues = [
      rama("arena", { tipo: "verificada", fecha: "2026-12-07", detalle: "" }, { tipo: "ninguno" }),
      rama("shein", { tipo: "ninguna" }, { tipo: "rebotado", fecha: "2026-11-29", para: "x@y.z" }),
    ];
    expect(cambiosEntre(antes, despues).map((c) => `${c.id}:${c.tipo}`)).toEqual(["arena:verificada", "shein:rebote"]);
  });
});
