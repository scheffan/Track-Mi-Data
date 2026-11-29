import { describe, expect, it } from "vitest";
import { AgrupadorRemitentes, categoriaDeducida, type Remitente } from "./clasificador";
import { armarMiArbol, type MiArbolGuardado } from "../modelo/miArbol";
import { cargarCatalogo } from "../modelo/catalogo";
import { construirArbol } from "../modelo/arbol";

const rem = (cambios: Partial<Remitente>): Remitente => ({
  dominio: "x.com", nombres: [], mensajes: 5, primero: "2026-01-01", ultimo: "2026-11-01", tipos: { compra: 1 }, enlacesBaja: [], esSpam: false, ...cambios,
});

describe("Categoría deducida", () => {
  it("reconoce marcas argentinas", () => {
    expect(categoriaDeducida(rem({ dominio: "bancogalicia.com.ar" }))).toBe("finanzas");
    expect(categoriaDeducida(rem({ dominio: "farmacity.com" }))).toBe("salud");
    expect(categoriaDeducida(rem({ dominio: "telecentro.net.ar" }))).toBe("hogar");
    expect(categoriaDeducida(rem({ dominio: "smiles.com.ar" }))).toBe("viajes");
    expect(categoriaDeducida(rem({ dominio: "sheinnotice.com" }))).toBe("compras");
    expect(categoriaDeducida(rem({ dominio: "info-farmacity.com.ar" }))).toBe("salud");
  });

  it("usa palabras del dominio o del nombre del remitente", () => {
    expect(categoriaDeducida(rem({ dominio: "arenabreakout.com" }))).toBe("entretenimiento");
    expect(categoriaDeducida(rem({ dominio: "xyz.com", nombres: ["Clínica del Sol"] }))).toBe("salud");
    expect(categoriaDeducida(rem({ dominio: "abc.com", nombres: ["Universidad Siglo 21"] }))).toBe("educacion");
  });

  it("si el nombre no dice nada, usa las pistas de los asuntos", () => {
    const g = new AgrupadorRemitentes();
    for (const asunto of ["Tu turno médico del lunes", "Recordatorio: tu turno", "Novedades"]) {
      g.agregar({ de: "avisos@qwerty.com", nombre: "Qwerty", dominio: "qwerty.com", asunto, fecha: "2026-11-01", esLista: false, enlacesBaja: [], bajaUnClic: false, etiquetas: [] });
    }
    expect(categoriaDeducida(g.resultado()[0])).toBe("salud");
  });

  it("lo laboral gana, y sin pistas queda en otras cuentas o suscripciones", () => {
    expect(categoriaDeducida(rem({ dominio: "galicia.com.ar", tipos: { laboral: 2 } }))).toBe("laboral");
    expect(categoriaDeducida(rem({ dominio: "zzz.com" }))).toBe("desconocida");
    expect(categoriaDeducida(rem({ dominio: "zzz.com", tipos: { newsletter: 4 } }))).toBe("suscripcion");
  });
});

describe("Mover a otra categoría", () => {
  it("tu elección gana sobre lo deducido y mueve la rama de rama gruesa", () => {
    const g: MiArbolGuardado = {
      version: 1, email: "yo@gmail.com", fecha: "2026-11-28", descartadas: [], acciones: [],
      remitentes: [rem({ dominio: "zzz.com", nombres: ["ZZZ"] })],
      categorias: { "zzz-com": "salud" },
    };
    const { catalogo, datos } = armarMiArbol(g, cargarCatalogo(), "2026-11-28");
    const rama = construirArbol(catalogo, datos, "2026-11-28").nodos.find((n) => n.id === "zzz-com")!;
    expect(rama).toMatchObject({ categoria: "salud", grupo: "grupo:salud" });
  });
});
