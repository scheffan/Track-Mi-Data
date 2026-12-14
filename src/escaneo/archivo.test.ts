import { describe, expect, it } from "vitest";
import { LectorArchivoCorreo } from "./archivo";
import { LectorMbox } from "./mbox";

/** Un mbox como el de Google Takeout: etiquetas X-Gmail-Labels e hilos X-GM-THRID. */
const TAKEOUT = [
  "From 1700000000000000001@xxx Mon Dec 01 10:00:00 +0000 2026",
  "X-GM-THRID: 111",
  "X-Gmail-Labels: Category Promotions,Opened",
  "From: Ofertas Tienda <ofertas@news.tienda-ficticia.com.ar>",
  "To: yo@gmail.com",
  "Subject: =?UTF-8?Q?=C2=A1Descuentos!?=",
  "Date: Mon, 01 Dec 2026 10:00:00 -0300",
  "List-Unsubscribe: <https://tienda-ficticia.com.ar/baja>",
  "",
  "Cuerpo que no se lee.",
  "",
  "From 1700000000000000002@xxx Tue Dec 02 10:00:00 +0000 2026",
  "X-GM-THRID: 222",
  "X-Gmail-Labels: Sent",
  "From: Yo <yo@gmail.com>",
  "To: privacidad@tienda-ficticia.com.ar",
  "Subject: Solicitud de supresión de datos [TMD-AB12C]",
  "Date: Tue, 02 Dec 2026 10:00:00 -0300",
  "",
  "Texto de la carta.",
  "",
  "From 1700000000000000003@xxx Thu Dec 04 10:00:00 +0000 2026",
  "X-GM-THRID: 222",
  "X-Gmail-Labels: Inbox,Opened",
  "From: Privacidad <privacidad@tienda-ficticia.com.ar>",
  "To: yo@gmail.com",
  "Subject: Re: Solicitud de supresión de datos [TMD-AB12C]",
  "Date: Thu, 04 Dec 2026 10:00:00 -0300",
  "",
  "Respuesta.",
  "",
].join("\n");

function leer(texto: string) {
  const correo = new LectorArchivoCorreo();
  const lector = new LectorMbox((m) => correo.agregar(m));
  // En pedazos chicos, como llega de un archivo grande.
  for (let i = 0; i < texto.length; i += 37) lector.agregar(texto.slice(i, i + 37));
  lector.terminar();
  return correo.resultado();
}

describe("modo sin Google: archivo .mbox (Takeout)", () => {
  const r = leer(TAKEOUT);

  it("deduce tu dirección por tus Enviados", () => {
    expect(r.email).toBe("yo@gmail.com");
  });

  it("agrupa las empresas y no cuenta tus propios mails", () => {
    expect(r.remitentes.map((x) => x.dominio)).toEqual(["tienda-ficticia.com.ar"]);
    expect(r.remitentes[0].mensajes).toBe(2);
    expect(r.remitentes[0].enlacesBaja).toContain("https://tienda-ficticia.com.ar/baja");
  });

  it("encuentra tu carta con código y la respuesta en el mismo hilo", () => {
    expect(r.cartas).toEqual([
      { codigo: "TMD-AB12C", para: "privacidad@tienda-ficticia.com.ar", fecha: "2026-12-02", hilo: "222", respuestas: [{ fecha: "2026-12-04", de: "privacidad@tienda-ficticia.com.ar" }] },
    ]);
  });

  it("sin etiquetas ni hilos (otro programa de correo) igual arma las empresas", () => {
    const sinGmail = leer(TAKEOUT.replace(/^X-G.*\n/gm, ""));
    expect(sinGmail.email).toBeNull();
    expect(sinGmail.remitentes[0].dominio).toBe("tienda-ficticia.com.ar");
  });
});
