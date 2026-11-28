import { describe, expect, it, vi } from "vitest";
import { ClienteGmail, convertirMensaje, enParalelo, ErrorGmail } from "./gmail";
import { crearLimitador, escanearGmail } from "./escaneoGmail";
import { armarMiArbol, type MiArbolGuardado } from "../modelo/miArbol";
import { cargarCatalogo } from "../modelo/catalogo";
import { construirArbol } from "../modelo/arbol";
import { DatosUsuario } from "../modelo/esquemas";

const respuesta = (status: number, cuerpo: unknown) =>
  new Response(typeof cuerpo === "string" ? cuerpo : JSON.stringify(cuerpo), { status });

describe("Cliente de Gmail", () => {
  it("convierte los encabezados de Gmail al formato del lector", () => {
    const m = convertirMensaje(
      [
        { name: "From", value: "Spotify <no-reply@news.spotify.com>" },
        { name: "Subject", value: "Novedades" },
        { name: "List-Unsubscribe", value: "<https://spotify.com/baja>" },
        { name: "Date", value: "Wed, 1 May 2024 09:00:00 +0000" },
      ],
      ["CATEGORY_PROMOTIONS"],
    )!;
    expect(m).toMatchObject({ de: "no-reply@news.spotify.com", dominio: "news.spotify.com", esLista: true, fecha: "2024-05-01" });
    expect(m.enlacesBaja).toEqual(["https://spotify.com/baja"]);
  });

  it("marca como spam lo que Gmail etiquetó así", () => {
    const m = convertirMensaje([{ name: "From", value: "x@truchos.com" }], ["SPAM"])!;
    expect(m.etiquetas).toEqual(["Spam"]);
  });

  it("pide solo formato metadata y los encabezados necesarios, con el token", async () => {
    const pedir = vi.fn().mockResolvedValue(respuesta(200, { payload: { headers: [{ name: "From", value: "a@b.com" }] } }));
    await new ClienteGmail("TOKEN", pedir).encabezados("abc");
    const [url, init] = pedir.mock.calls[0];
    expect(url).toContain("/messages/abc?");
    expect(url).toContain("format=metadata");
    expect(url).not.toContain("format=full");
    expect(init.headers.Authorization).toBe("Bearer TOKEN");
  });

  it("si Google frena por velocidad (429), espera y reintenta", async () => {
    vi.useFakeTimers();
    const pedir = vi
      .fn()
      .mockResolvedValueOnce(respuesta(429, "rate limit"))
      .mockResolvedValueOnce(respuesta(200, { emailAddress: "yo@gmail.com", messagesTotal: 1 }));
    const promesa = new ClienteGmail("T", pedir).perfil();
    await vi.runAllTimersAsync();
    expect((await promesa).emailAddress).toBe("yo@gmail.com");
    expect(pedir).toHaveBeenCalledTimes(2);
    vi.useRealTimers();
  });

  it("explica el error cuando la cuenta no tiene acceso", async () => {
    const pedir = vi.fn().mockResolvedValue(respuesta(403, "forbidden"));
    await expect(new ClienteGmail("T", pedir).perfil()).rejects.toThrow(ErrorGmail);
  });

  it("lista paginando hasta el máximo pedido", async () => {
    const pedir = vi
      .fn()
      .mockResolvedValueOnce(respuesta(200, { messages: [{ id: "1" }, { id: "2" }], nextPageToken: "p2" }))
      .mockResolvedValueOnce(respuesta(200, { messages: [{ id: "3" }] }));
    const ids = await new ClienteGmail("T", pedir).listar("CATEGORY_UPDATES", 10);
    expect(ids).toEqual(["1", "2", "3"]);
    expect(pedir.mock.calls[0][0]).toContain("labelIds=CATEGORY_UPDATES");
    expect(pedir.mock.calls[0][0]).not.toContain("q=");
  });
});

describe("Utilidades del escaneo", () => {
  it("nunca supera la cantidad de tareas simultáneas", async () => {
    let activas = 0;
    let maximo = 0;
    await enParalelo(Array.from({ length: 30 }, (_, i) => i), 4, async () => {
      activas++;
      maximo = Math.max(maximo, activas);
      await new Promise((r) => setTimeout(r, 2));
      activas--;
    });
    expect(maximo).toBe(4);
  });

  it("se detiene cuando se cancela", async () => {
    let hechas = 0;
    let cancelado = false;
    await enParalelo(Array.from({ length: 100 }, (_, i) => i), 2, async () => {
      hechas++;
      if (hechas === 10) cancelado = true;
    }, () => cancelado);
    expect(hechas).toBeLessThan(15);
  });

  it("el limitador espacia los pedidos", async () => {
    const limitar = crearLimitador(50); // uno cada 20 ms
    const t0 = Date.now();
    for (let i = 0; i < 6; i++) await limitar();
    expect(Date.now() - t0).toBeGreaterThanOrEqual(90);
  });
});

describe("Mi árbol", () => {
  const guardado: MiArbolGuardado = {
    version: 1,
    email: "yo@gmail.com",
    fecha: "2026-11-28",
    descartadas: ["tiendaxyz-com-ar"],
    acciones: [],
    remitentes: [
      { dominio: "mercadolibre.com.ar", nombres: ["Mercado Libre"], mensajes: 5, primero: "2020-01-01", ultimo: "2026-11-01", tipos: { bienvenida: 1, compra: 4 }, enlacesBaja: [], esSpam: false },
      { dominio: "tiendaxyz.com.ar", nombres: ["Tienda XYZ"], mensajes: 2, primero: null, ultimo: null, tipos: { compra: 2 }, enlacesBaja: [], esSpam: false },
      { dominio: "nuevaapp.io", nombres: ["Nueva App"], mensajes: 3, primero: null, ultimo: null, tipos: { bienvenida: 1 }, enlacesBaja: [], esSpam: false },
    ],
  };
  const { catalogo, datos } = armarMiArbol(guardado, cargarCatalogo());

  it("arma datos válidos para el árbol a partir del correo", () => {
    expect(() => DatosUsuario.parse(datos)).not.toThrow();
    expect(datos.identificadores[0].valor).toBe("yo@gmail.com");
  });

  it("respeta lo que el usuario descartó y suma lo desconocido al catálogo", () => {
    const ids = datos.hallazgos.map((h) => h.entidad_id);
    expect(ids).toContain("mercadolibre");
    expect(ids).toContain("nuevaapp-io");
    expect(ids).not.toContain("tiendaxyz-com-ar");
    expect(catalogo.entidades.some((e) => e.id === "nuevaapp-io")).toBe(true);
  });

  it("el árbol resultante tiene raíces, ramas y hojas", () => {
    const arbol = construirArbol(catalogo, datos);
    expect(arbol.nodos.some((n) => n.nivel === "dato")).toBe(true);
    expect(arbol.nodos.filter((n) => n.nivel === "rama")).toHaveLength(2);
  });
});

describe("Escaneo tolerante a fallas", () => {
  const guardar = { leer: 0 };
  function clienteFalso(fallarEn: Set<string>, estado = 500) {
    const c = new ClienteGmail("T", vi.fn());
    c.perfil = async () => ({ emailAddress: "yo@gmail.com", messagesTotal: 10 });
    c.listar = async (cat: string) => (cat === "CATEGORY_UPDATES" ? ["1", "2", "3", "4", "5", "6"] : []);
    c.encabezados = async (id: string) => {
      guardar.leer++;
      if (fallarEn.has(id)) throw new ErrorGmail(estado, `falló ${id}`);
      return convertirMensaje([{ name: "From", value: `x@empresa${id}.com` }, { name: "Subject", value: "Bienvenido" }], []);
    };
    return c;
  }
  const opciones = (cliente: ClienteGmail) => ({
    porCategoria: 10,
    alProgresar: () => undefined,
    alActualizar: () => undefined,
    cancelado: () => false,
    conexion: { token: async () => "T", cliente: () => cliente, revocar: vi.fn().mockResolvedValue(undefined) },
  });

  it("un mail que falla no frena el escaneo: se saltea y se cuenta", async () => {
    const r = await escanearGmail(opciones(clienteFalso(new Set(["3"]))));
    expect(r.fallidos).toBe(1);
    expect(r.interrumpido).toBeNull();
    expect(r.remitentes).toHaveLength(5);
  });

  it("si el permiso vence, se corta pero conserva lo leído", async () => {
    const r = await escanearGmail(opciones(clienteFalso(new Set(["4", "5", "6"]), 401)));
    expect(r.interrumpido).toContain("falló");
    expect(r.remitentes.length).toBeGreaterThan(0);
  });

  it("siempre revoca el permiso al terminar", async () => {
    const o = opciones(clienteFalso(new Set()));
    await escanearGmail(o);
    expect(o.conexion.revocar).toHaveBeenCalledWith("T");
  });

  it("reintenta un 403 de Google cuando el motivo es la velocidad", async () => {
    vi.useFakeTimers();
    const cuerpo = { error: { message: "Rate Limit Exceeded", errors: [{ reason: "userRateLimitExceeded" }] } };
    const pedir = vi
      .fn()
      .mockResolvedValueOnce(respuesta(403, cuerpo))
      .mockResolvedValueOnce(respuesta(200, { emailAddress: "yo@gmail.com", messagesTotal: 1 }));
    const promesa = new ClienteGmail("T", pedir).perfil();
    await vi.runAllTimersAsync();
    expect((await promesa).emailAddress).toBe("yo@gmail.com");
    vi.useRealTimers();
  });

  it("muestra el motivo real que da Google cuando no es por velocidad", async () => {
    const cuerpo = { error: { message: "Request had insufficient authentication scopes.", errors: [{ reason: "insufficientPermissions" }] } };
    const pedir = vi.fn().mockResolvedValue(respuesta(403, cuerpo));
    await expect(new ClienteGmail("T", pedir).perfil()).rejects.toThrow(/insufficientPermissions/);
  });
});
