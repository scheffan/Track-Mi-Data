import { describe, expect, it } from "vitest";
import { accionReclamoEnviado, estadoBorrado, verificarAcciones } from "./poda";
import { anotarRespuestas, clasificarRespuesta, codigoCarta, entidadDeCarta, PATRON_CODIGO, textoDenuncia, type CartaEnviada } from "./correspondencia";
import { armarMiArbol, type MiArbolGuardado } from "./miArbol";
import { cargarCatalogo } from "./catalogo";
import type { Remitente } from "../escaneo/clasificador";

const plantilla = { id: "p", jurisdiccion: "AR_25326", tipo_accion: "reclamo_supresion", plazo_respuesta_dias: 5, tipo_plazo: "habiles", referencias_legales: [], asunto: "", cuerpo: "", campos: [] } as never;

describe("Código de la carta", () => {
  it("es estable, legible y entra en el patrón del asunto", () => {
    const c = codigoCarta("mercadolibre", "2026-11-29");
    expect(c).toBe(codigoCarta("mercadolibre", "2026-11-29"));
    expect(c).not.toBe(codigoCarta("mercadolibre", "2026-11-30"));
    expect(`Pedido de supresión [${c}]`.match(PATRON_CODIGO)?.[1]).toBe(c);
  });

  it("identifica la empresa de una carta por su código o por el dominio", () => {
    const entidades = [{ id: "a", dominio: "a.com" }, { id: "b", dominio: "b.com" }] as never[];
    const carta = (codigo: string, para: string): CartaEnviada => ({ codigo, para, fecha: "2026-11-29", hilo: "h", respuestas: [] });
    expect(entidadDeCarta(carta(codigoCarta("b", "2026-11-29"), "x@otro.com"), entidades, (e: { dominio: string }) => e.dominio)).toMatchObject({ id: "b" });
    expect(entidadDeCarta(carta("TMD-ZZZZZ", "privacidad@mail.a.com"), entidades, (e: { dominio: string }) => e.dominio)).toMatchObject({ id: "a" });
  });
});

describe("Respuestas", () => {
  const carta = accionReclamoEnviado("h1", plantilla, "2026-11-20", "TMD-AAAAA");

  it("una respuesta en el hilo de la carta: respondió (seguro), y no vence", () => {
    const [a] = anotarRespuestas([carta], [{ codigo: "TMD-AAAAA", para: "p@x.com", fecha: "2026-11-20", hilo: "t1", respuestas: [{ fecha: "2026-11-24", de: "p@x.com" }] }], () => null);
    expect(a).toMatchObject({ respondio: "2026-11-24", respuesta_posible: false, hilo: "t1" });
    const [v] = verificarAcciones([a], () => undefined, "2026-12-10", "2026-12-10");
    expect(v.estado).toBe("enviado");
    expect(estadoBorrado([v])).toMatchObject({ tipo: "respondio", cuando: "2026-11-24", posible: false });
  });

  it("un mail con asunto de privacidad después de la carta: posible respuesta", () => {
    const [a] = anotarRespuestas([carta], [], () => "2026-11-22");
    expect(a).toMatchObject({ respondio: "2026-11-22", respuesta_posible: true });
  });

  it("sin respuesta, vence el plazo legal", () => {
    const [v] = verificarAcciones(anotarRespuestas([carta], [], () => null), () => undefined, "2026-12-10", "2026-12-10");
    expect(estadoBorrado([v]).tipo).toBe("vencido");
  });

  it("clasificar: confirmó → borrado; pide datos → se sigue esperando hasta otra respuesta", () => {
    const respondida = { ...carta, respondio: "2026-11-24" };
    expect(estadoBorrado(clasificarRespuesta([respondida], new Set(["h1"]), "confirmo", "2026-11-25")).tipo).toBe("confirmado");
    expect(estadoBorrado(clasificarRespuesta([respondida], new Set(["h1"]), "rechazo", "2026-11-25")).tipo).toBe("rechazado");
    const espera = clasificarRespuesta([respondida], new Set(["h1"]), "pide_datos", "2026-11-25");
    expect(estadoBorrado(espera).tipo).toBe("enviado");
    expect(estadoBorrado([{ ...espera[0], respondio: "2026-11-27" }]).tipo).toBe("respondio");
  });
});

describe("Recuperar desde Enviados", () => {
  it("una carta en tus Enviados que no está en el navegador se recupera con su respuesta", () => {
    const rem: Remitente = { dominio: "tienda.com", nombres: ["Tienda"], mensajes: 3, primero: "2026-01-01", ultimo: "2026-11-01", tipos: { newsletter: 3 }, enlacesBaja: [], esSpam: false };
    const guardado: MiArbolGuardado = {
      version: 1, email: "yo@gmail.com", fecha: "2026-11-28", descartadas: [], remitentes: [rem], acciones: [],
      cartas: [{ codigo: codigoCarta("tienda-com", "2026-11-20"), para: "privacidad@tienda.com", fecha: "2026-11-20", hilo: "t9", respuestas: [{ fecha: "2026-11-23", de: "privacidad@tienda.com" }] }],
    };
    const { datos } = armarMiArbol(guardado, cargarCatalogo(), "2026-11-28");
    const a = datos.acciones.find((x) => x.tipo === "reclamo_supresion")!;
    expect(a).toMatchObject({ fecha_envio: "2026-11-20", respondio: "2026-11-23", hilo: "t9" });
    expect(estadoBorrado([a]).tipo).toBe("respondio");
  });
});

describe("Denuncia", () => {
  it("arma la denuncia ante la AAIP con las fechas y el código", () => {
    const t = textoDenuncia({ empresa: "Tienda", dominio: "tienda.com", nombre: "Ana", email: "ana@x.com", fechaEnvio: "2026-11-20", vence: "2026-11-27", codigo: "TMD-AAAAA", jurisdiccion: "AR_25326" });
    expect(t).toContain("20/11/2026");
    expect(t).toContain("27/11/2026");
    expect(t).toContain("TMD-AAAAA");
    expect(t).toContain("Ley 25.326");
  });
});

import { candidatosDestinatario } from "./poda";
describe("A quién mandar la carta", () => {
  it("primero el catálogo, después las direcciones reales (sin no-reply) y por último las habituales", () => {
    const c = candidatosDestinatario(null, "shopping.com.ar", ["no-reply@shopping.com.ar", "Atencion@Shopping.com.ar", "newsletter@shopping.com.ar"]);
    expect(c.map((x) => x.mail)).toEqual([
      "atencion@shopping.com.ar",
      "privacidad@shopping.com.ar",
      "privacy@shopping.com.ar",
      "datospersonales@shopping.com.ar",
    ]);
    expect(candidatosDestinatario("datos@gym.example", "gym.example", [])[0]).toEqual({ mail: "datos@gym.example", origen: "catalogo" });
  });
});
