import { describe, expect, it } from "vitest";
import contactos from "../datos/fuentes/contactos.json";
import cuentas from "../datos/fuentes/borrar-cuenta.json";
import { armarFuentes, buscar } from "./fuentes";
import { candidatosDestinatario, destinatarioPropuesto, estadoBorrado, accionReclamoEnviado, verificarAcciones } from "./poda";
import { anotarRespuestas } from "./correspondencia";

const f = armarFuentes(contactos as never, cuentas as never);

describe("Bases abiertas", () => {
  it("encuentra el contacto de privacidad aunque el remitente use otro dominio de la marca", () => {
    expect(buscar(f.contactos, "sheinnotice.com")?.email).toBe("privacy@sheingroup.com");
    expect(buscar(f.contactos, "shein.com")?.verificado).toBe(true);
  });

  it("encuentra cómo borrar la cuenta (JustDeleteMe)", () => {
    const spotify = buscar(f.cuentas, "spotify.com");
    expect(spotify?.url).toMatch(/^https?:\/\//);
    expect(["f", "m", "d", "i"]).toContain(spotify?.dificultad);
  });

  it("no confunde marcas que solo empiezan igual (arenabreakout ≠ arena.net)", () => {
    expect(buscar(f.cuentas, "arenabreakoutinfinite.com")?.url ?? "").not.toMatch(/guildwars|arena\.net/);
  });

  it("no inventa coincidencias con dominios desconocidos", () => {
    expect(buscar(f.contactos, "zzqqxx-inexistente.com.ar")).toBeNull();
  });
});

describe("Destinatarios", () => {
  it("la base abierta va antes que las suposiciones, y las suposiciones nunca se proponen de entrada", () => {
    const c = candidatosDestinatario(null, "sheinnotice.com", ["noreply@sheinnotice.com"], { email: "privacy@sheingroup.com", verificado: true });
    expect(c[0]).toEqual({ mail: "privacy@sheingroup.com", origen: "base" });
    expect(destinatarioPropuesto(c)).toBe("privacy@sheingroup.com");
    expect(destinatarioPropuesto(candidatosDestinatario(null, "x.com", []))).toBe("");
  });

  it("no vuelve a proponer una dirección que rebotó", () => {
    const c = candidatosDestinatario(null, "x.com", [], null, ["privacidad@x.com"]);
    expect(c.map((x) => x.mail)).not.toContain("privacidad@x.com");
  });
});

describe("Rebotes", () => {
  it("un aviso de mailer-daemon en el hilo marca la carta como rebotada y no vence", () => {
    const plantilla = { id: "p", jurisdiccion: "AR_25326", tipo_accion: "reclamo_supresion", plazo_respuesta_dias: 5, tipo_plazo: "habiles", referencias_legales: [], asunto: "", cuerpo: "", campos: [] } as never;
    const carta = accionReclamoEnviado("h1", plantilla, "2026-11-20", "TMD-BBBBB");
    const [a] = anotarRespuestas(
      [carta],
      [{ codigo: "TMD-BBBBB", para: "privacidad@x.com", fecha: "2026-11-20", hilo: "t", respuestas: [{ fecha: "2026-11-20", de: "mailer-daemon@googlemail.com" }] }],
      () => null,
    );
    expect(a).toMatchObject({ rebote: "2026-11-20", rebote_a: "privacidad@x.com" });
    const [v] = verificarAcciones([a], () => undefined, "2026-12-10", "2026-12-10");
    expect(estadoBorrado([v])).toEqual({ tipo: "rebotado", fecha: "2026-11-20", para: "privacidad@x.com" });
  });
});
