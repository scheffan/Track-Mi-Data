import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { cargarCatalogo } from "../modelo/catalogo";
import { Entidad, Hallazgo } from "../modelo/esquemas";
import { decodificarMime, LectorMbox, parsearDireccion, type EncabezadosMensaje } from "./mbox";
import { dominioBase, marca } from "./dominios";
import { AgrupadorRemitentes, clasificarMensaje, emparejar, proponerHallazgos } from "./clasificador";

const texto = readFileSync(new URL("./fixtures/correo-ficticio.mbox", import.meta.url), "utf-8");

function leer(trozo: number): { mensajes: EncabezadosMensaje[]; total: number } {
  const mensajes: EncabezadosMensaje[] = [];
  const lector = new LectorMbox((m) => mensajes.push(m));
  for (let i = 0; i < texto.length; i += trozo) lector.agregar(texto.slice(i, i + trozo));
  lector.terminar();
  return { mensajes, total: lector.mensajes };
}

describe("Lector MBOX", () => {
  it("encuentra los 7 mails del archivo ficticio", () => {
    expect(leer(1 << 20).total).toBe(7);
  });

  it("da el mismo resultado aunque los pedazos corten las líneas por la mitad", () => {
    expect(leer(7).mensajes).toEqual(leer(1 << 20).mensajes);
  });

  it("no confunde una línea del cuerpo con el inicio de otro mail ni lee el contenido", () => {
    const { mensajes } = leer(4096);
    expect(mensajes.every((m) => !m.asunto.includes("ofertas"))).toBe(true);
  });

  it("decodifica asuntos con acentos (Base64 y Quoted-Printable)", () => {
    const { mensajes } = leer(4096);
    expect(mensajes[0].asunto).toBe("¡Bienvenida a Mercado Libre!");
    expect(mensajes[2].asunto).toBe("Novedades de música para vos");
    expect(decodificarMime("=?UTF-8?Q?Ca=C3=B1a?=")).toBe("Caña");
  });

  it("lee remitente, fecha, enlaces de baja (en encabezado doblado) y etiquetas de Gmail", () => {
    const { mensajes } = leer(4096);
    expect(mensajes[0]).toMatchObject({ de: "no-reply@mail.mercadolibre.com.ar", nombre: "Mercado Libre", fecha: "2024-03-04" });
    expect(mensajes[2].enlacesBaja).toEqual([
      "mailto:unsub@news.spotify.com?subject=baja",
      "https://www.spotify.com/account/unsubscribe?u=abc",
    ]);
    expect(mensajes[2].esLista).toBe(true);
    expect(mensajes[5].etiquetas).toEqual(["Spam"]);
  });

  it("parsea direcciones con y sin nombre", () => {
    expect(parsearDireccion('"Ana" <Ana@Ejemplo.com>')).toEqual({ direccion: "ana@ejemplo.com", nombre: "Ana" });
    expect(parsearDireccion("solo@ejemplo.com")).toEqual({ direccion: "solo@ejemplo.com", nombre: "" });
  });
});

describe("Dominios", () => {
  it("lleva subdominios al dominio base, respetando sufijos como .com.ar", () => {
    expect(dominioBase("mail.mercadolibre.com.ar")).toBe("mercadolibre.com.ar");
    expect(dominioBase("news.spotify.com")).toBe("spotify.com");
    expect(dominioBase("afip.gob.ar")).toBe("afip.gob.ar");
    expect(marca("mercadolibre.com.ar")).toBe("mercadolibre");
  });
});

describe("Clasificador", () => {
  const catalogo = cargarCatalogo();
  const agrupador = new AgrupadorRemitentes();
  leer(4096).mensajes.forEach((m) => agrupador.agregar(m));
  const remitentes = agrupador.resultado();
  const propuestas = proponerHallazgos(remitentes, catalogo, "email-yo", "2026-11-28");
  const de = (dominio: string) => propuestas.find((p) => p.remitente.dominio === dominio);

  it("reconoce el tipo de mail por el asunto", () => {
    expect(clasificarMensaje("¡Bienvenida a Mercado Libre!", false)).toContain("bienvenida");
    expect(clasificarMensaje("Pedido #1234 enviado", false)).toContain("compra");
    expect(clasificarMensaje("Nuevo inicio de sesión", false)).toContain("seguridad");
    expect(clasificarMensaje("Hola", true)).toEqual(["newsletter"]);
  });

  it("agrupa los mails de una misma empresa aunque vengan de subdominios distintos", () => {
    const ml = remitentes.find((r) => r.dominio === "mercadolibre.com.ar")!;
    expect(ml.mensajes).toBe(2);
    expect(ml.tipos).toMatchObject({ bienvenida: 1, compra: 1 });
  });

  it("ignora mails de personas (Gmail, Outlook…) y el spam", () => {
    expect(remitentes.some((r) => r.dominio === "gmail.com")).toBe(false);
    expect(de("sorteos-truchos.com")).toBeUndefined();
  });

  it("empareja con el catálogo y crea entidades nuevas para lo desconocido", () => {
    expect(emparejar("mercadolibre.com.ar", catalogo)?.entidad.id).toBe("mercadolibre");
    expect(de("spotify.com")!.entidad.id).toBe("spotify");
    const tienda = de("tiendaxyz.com.ar")!;
    expect(tienda.nueva).toBe(true);
    expect(tienda.entidad.categoria).toBe("compras"); // "tienda" en el dominio
    expect(tienda.entidad.pais).toBe("AR");
  });

  it("propone datos probables según el tipo de relación", () => {
    expect(de("mercadolibre.com.ar")!.hallazgo.datos_expuestos).toEqual(
      expect.arrayContaining(["email", "nombre", "password", "historial_compras", "direccion"]),
    );
    expect(de("spotify.com")!.hallazgo.datos_expuestos).toEqual(["email"]);
    expect(de("mercadolibre.com.ar")!.hallazgo.confianza).toBe("alta");
  });

  it("guarda el enlace de baja del newsletter para la fase de acciones", () => {
    expect(de("spotify.com")!.remitente.enlacesBaja).toHaveLength(2);
  });

  it("todo lo propuesto respeta el contrato de datos", () => {
    for (const p of propuestas) {
      expect(() => Entidad.parse(p.entidad)).not.toThrow();
      expect(() => Hallazgo.parse(p.hallazgo)).not.toThrow();
    }
  });
});

describe("Qué es cada remitente", () => {
  it("guarda las direcciones y los asuntos más recientes (máximo 3)", () => {
    const a = new AgrupadorRemitentes();
    const base = { nombre: "Entregar", dominio: "entregar.com", enlacesBaja: [], esLista: true, etiquetas: [], bajaUnClic: false };
    a.agregar({ ...base, de: "news@entregar.com", asunto: "Viejo", fecha: "2024-01-01" });
    a.agregar({ ...base, de: "pedidos@entregar.com", asunto: "Tu pedido llegó", fecha: "2026-11-01" });
    a.agregar({ ...base, de: "news@entregar.com", asunto: "Ofertas", fecha: "2026-10-01" });
    a.agregar({ ...base, de: "news@entregar.com", asunto: "Más ofertas", fecha: "2026-09-01" });
    const r = a.resultado()[0];
    expect(r.direcciones).toEqual(["news@entregar.com", "pedidos@entregar.com"]);
    expect(r.asuntos!.map((x) => x.asunto)).toEqual(["Tu pedido llegó", "Ofertas", "Más ofertas"]);
  });
});
