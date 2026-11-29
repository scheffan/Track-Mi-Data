import { describe, expect, it } from "vitest";
import { cargarCatalogo, cargarDatasetFicticio } from "./catalogo";
import { construirArbol } from "./arbol";
import { calcularVista, esSoloPublicidad, hermanos, SIN_FILTROS, vecino } from "./vista";
import {
  accionBajaEnviada,
  cartaParaEntidad,
  enlaceBorrador,
  jurisdiccionPara,
  planBaja,
  resumirPlan,
  verificarAcciones,
} from "./poda";
import { armarMiArbol, type MiArbolGuardado } from "./miArbol";
import type { Remitente } from "../escaneo/clasificador";
import { convertirMensaje } from "../conexiones/gmail";

const rem = (cambios: Partial<Remitente>): Remitente => ({
  dominio: "x.com",
  nombres: ["X"],
  mensajes: 4,
  primero: "2024-01-01",
  ultimo: "2026-11-20",
  tipos: { newsletter: 4 },
  enlacesBaja: [],
  esSpam: false,
  ...cambios,
});

describe("Método de baja", () => {
  it("prefiere la baja de un clic, después el enlace, después el mail", () => {
    expect(planBaja("a", rem({ unClic: true, enlacesBaja: ["mailto:b@x.com", "https://x.com/baja"] })).metodo).toBe("un_clic");
    expect(planBaja("a", rem({ enlacesBaja: ["https://x.com/baja"] })).metodo).toBe("enlace");
    expect(planBaja("a", rem({ enlacesBaja: ["mailto:b@x.com"] })).metodo).toBe("mail");
    expect(planBaja("a", rem({})).metodo).toBe("ninguno");
  });

  it("agrupa el plan por método para el resumen previo", () => {
    const r = resumirPlan([
      planBaja("a", rem({ unClic: true, enlacesBaja: ["https://a.com/b"] })),
      planBaja("b", rem({ enlacesBaja: ["https://b.com/b"] })),
      planBaja("c", rem({})),
    ]);
    expect([r.un_clic.length, r.enlace.length, r.mail.length, r.ninguno.length]).toEqual([1, 1, 0, 1]);
  });

  it("lee del encabezado si el remitente ofrece baja de un clic (RFC 8058)", () => {
    const m = convertirMensaje(
      [
        { name: "From", value: "news@tienda.com" },
        { name: "List-Unsubscribe", value: "<https://tienda.com/baja?u=1>, <mailto:baja@tienda.com>" },
        { name: "List-Unsubscribe-Post", value: "List-Unsubscribe=One-Click" },
      ],
      [],
    )!;
    expect(m.bajaUnClic).toBe(true);
  });
});

describe("Desuscribir no es borrar", () => {
  const catalogo = cargarCatalogo(true);
  const datos = cargarDatasetFicticio();
  const hallazgo = datos.hallazgos.find((h) => h.entidad_id === "spokeo")!;
  const conBaja = {
    ...datos,
    acciones: [
      ...datos.acciones.filter((a) => a.hallazgo_id !== hallazgo.id),
      { ...accionBajaEnviada(hallazgo.id, "2026-11-01"), estado: "resuelto" as const },
    ],
  };

  it("una baja resuelta deja la rama como 'desuscripto' y las hojas siguen ahí", () => {
    const a = construirArbol(catalogo, conBaja, "2026-11-28");
    expect(a.nodos.find((n) => n.id === "spokeo")!.estado).toBe("desuscripto");
    expect(a.nodos.filter((n) => n.entidad_id === "spokeo" && n.nivel === "hoja").every((h) => !h.cae)).toBe(true);
  });
});

describe("Verificación en el siguiente escaneo", () => {
  const baja = accionBajaEnviada("h1", "2026-11-20"); // vence el 22/11

  it("si la empresa siguió escribiendo después del plazo, la baja vence", () => {
    const [a] = verificarAcciones([baja], () => rem({ ultimo: "2026-11-25" }), "2026-11-28", "2026-11-28");
    expect(a.estado).toBe("vencido");
  });

  it("si no escribió más después del plazo, la baja se da por cumplida", () => {
    const [a] = verificarAcciones([baja], () => rem({ ultimo: "2026-11-19" }), "2026-11-28", "2026-11-28");
    expect(a.estado).toBe("resuelto");
  });

  it("antes del plazo no se decide nada", () => {
    const [a] = verificarAcciones([baja], () => rem({ ultimo: "2026-11-19" }), "2026-11-21", "2026-11-21");
    expect(a.estado).toBe("enviado");
  });

  it("al armar mi árbol, las bajas se verifican con los remitentes escaneados", () => {
    const guardado: MiArbolGuardado = {
      version: 1,
      email: "yo@gmail.com",
      fecha: "2026-11-28",
      descartadas: [],
      remitentes: [rem({ dominio: "tienda.com", ultimo: "2026-11-27", enlacesBaja: ["https://tienda.com/b"] })],
      acciones: [accionBajaEnviada("h-correo-tienda-com", "2026-11-20")],
    };
    const { datos, remitenteDe } = armarMiArbol(guardado, cargarCatalogo(), "2026-11-28");
    expect(datos.acciones[0].estado).toBe("vencido");
    expect(remitenteDe.get("tienda-com")?.dominio).toBe("tienda.com");
  });
});

describe("Limpieza de datos (cartas)", () => {
  const catalogo = cargarCatalogo();
  const spotify = catalogo.entidades.find((e) => e.id === "spotify")!;

  it("usa la ley europea para empresas de la UE y la argentina para el resto", () => {
    expect(jurisdiccionPara(spotify)).toBe("UE_GDPR");
    expect(jurisdiccionPara(catalogo.entidades.find((e) => e.id === "mercadolibre")!)).toBe("AR_25326");
  });

  it("arma la carta completa con tus datos y los que tiene la empresa", () => {
    const r = cartaParaEntidad(catalogo, spotify, ["email", "fecha_nacimiento"], { nombre: "Ana Ejemplo", email: "ana@example.com" }, "2026-11-28")!;
    expect(r.carta.faltantes).toEqual([]);
    expect(r.carta.cuerpo).toContain("Ana Ejemplo");
    expect(r.carta.cuerpo).toContain("fecha de nacimiento");
    expect(r.carta.cuerpo).toContain("28/11/2026");
  });

  it("el borrador solo pone destinatario si es un mail válido", () => {
    expect(enlaceBorrador("privacidad@x.com", "Asunto", "Hola")).toMatch(/^mailto:privacidad%40x\.com\?subject=/);
    expect(enlaceBorrador("Configuración de la cuenta", "A", "B")).toMatch(/^mailto:\?subject=/);
  });
});

describe("Navegación con flechas", () => {
  const arbol = construirArbol(cargarCatalogo(true), cargarDatasetFicticio(), "2026-11-28");
  const vista = calcularVista(arbol, null, SIN_FILTROS).arbol;

  it("los hermanos de una empresa son las de su misma rama gruesa", () => {
    const h = hermanos(vista, "spokeo");
    expect(h.every((n) => n.grupo === "grupo:broker")).toBe(true);
    expect(h.length).toBeGreaterThan(1);
  });

  it("vecino da la vuelta al llegar al final", () => {
    const lista = [{ id: "a" }, { id: "b" }, { id: "c" }];
    expect(vecino(lista, "c", 1)?.id).toBe("a");
    expect(vecino(lista, "a", -1)?.id).toBe("c");
    expect(vecino(lista, null, 1)?.id).toBe("a");
  });
});

describe("Filtro 'solo publicidad'", () => {
  it("incluye solo empresas que únicamente mandan newsletters", () => {
    const base = { relaciones: [] } as unknown as Parameters<typeof esSoloPublicidad>[0];
    expect(esSoloPublicidad({ ...base, relaciones: ["suscripcion"] })).toBe(true);
    expect(esSoloPublicidad({ ...base, relaciones: ["suscripcion", "compras"] })).toBe(false);
    expect(esSoloPublicidad({ ...base, relaciones: [] })).toBe(false);
  });
});

describe("Enlaces de Gmail (sin depender de un programa de correo)", () => {
  it("separa un mailto en destinatario, asunto y cuerpo", async () => {
    const { parsearMailto } = await import("./poda");
    expect(parsearMailto("mailto:noreply@juego.com?subject=unsubscribe&body=chau")).toEqual({
      para: "noreply@juego.com",
      asunto: "unsubscribe",
      cuerpo: "chau",
    });
  });

  it("arma la ventana de redactar de Gmail en la cuenta correcta", async () => {
    const { enlaceGmailRedactar } = await import("./poda");
    const url = new URL(enlaceGmailRedactar({ para: "baja@x.com", asunto: "Baja", cuerpo: "Hola", cuenta: "yo@gmail.com" }));
    expect(url.origin + url.pathname).toBe("https://mail.google.com/mail/");
    expect(url.searchParams.get("view")).toBe("cm");
    expect(url.searchParams.get("to")).toBe("baja@x.com");
    expect(url.searchParams.get("authuser")).toBe("yo@gmail.com");
  });

  it("abre Gmail filtrado por el remitente", async () => {
    const { enlaceGmailRemitente } = await import("./poda");
    expect(enlaceGmailRemitente("entregar.com", "yo@gmail.com")).toBe(
      "https://mail.google.com/mail/?authuser=yo%40gmail.com#search/from%3Aentregar.com",
    );
  });
});
