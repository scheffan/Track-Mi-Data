import { describe, expect, it } from "vitest";
import { cargarCatalogo, cargarDatasetFicticio } from "./catalogo";
import { Accion, Flujo, Jurisdiccion, VariablePlantilla } from "./esquemas";
import { verificarIntegridad } from "./integridad";
import { calcularVencimiento, generarCarta, variablesUsadas } from "./plantillas";
import { construirArbol, relacionados } from "./arbol";

const catalogoReal = cargarCatalogo();
const catalogoDemo = cargarCatalogo(true);
const datos = cargarDatasetFicticio();

describe("Catálogo", () => {
  it("tiene entidades reales que respetan el contrato", () => {
    expect(catalogoReal.entidades.length).toBeGreaterThanOrEqual(27);
  });

  it("cada canal oficial dice de dónde sale y cuándo se revisó", () => {
    for (const e of catalogoReal.entidades.filter((x) => x.canales?.length)) {
      expect(e.fuente_url, e.id).toMatch(/^https:\/\//);
      expect(e.verificado_el, e.id).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(e.fuente_url!.includes(e.dominio.split(".")[0]) || e.id === "banco-galicia", e.id).toBe(true);
    }
  });

  it("cubre las categorías pedidas: brokers, redes, compras y artículos", () => {
    const categorias = new Set(catalogoReal.entidades.map((e) => e.categoria));
    for (const c of ["broker", "red_social", "compras", "articulo"] as const) {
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

  it("las raíces son tus datos, las ramas las empresas y las hojas cada dato que tiene cada una", () => {
    expect(nodo("dato:dni").nivel).toBe("dato");
    expect(nodo("mercadopago").nivel).toBe("rama");
    expect(nodo("mercadopago").consentida).toBe(true);
    expect(nodo("spokeo").consentida).toBe(false);
    expect(nodo("spokeo:direccion").nivel).toBe("hoja");
    const hojas = arbol.nodos.filter((n) => n.nivel === "hoja").length;
    const esperadas = new Set(datos.hallazgos.flatMap((h) => h.datos_expuestos.map((d) => `${h.entidad_id}:${d}`))).size;
    expect(hojas).toBe(esperadas);
  });

  it("pinta cada rama según el estado del pedido", () => {
    expect(nodo("whitepages").estado).toBe("resuelto");
    expect(nodo("spokeo").estado).toBe("en_proceso");
    expect(nodo("mylife").estado).toBe("vencido");
    expect(nodo("arca").estado).toBe("retenido");
    expect(nodo("foro-retro").estado).toBe("en_proceso");
    expect(nodo("beenverified").estado).toBe("sin_accion");
  });

  it("si se borra todo, cae todo el follaje de la rama", () => {
    const hojas = arbol.nodos.filter((n) => n.entidad_id === "whitepages" && n.nivel === "hoja");
    expect(hojas.length).toBeGreaterThan(0);
    expect(hojas.every((h) => h.cae)).toBe(true);
    expect(nodo("whitepages").cae).toBe(true);
  });

  it("un borrado parcial hace caer solo esa hoja", () => {
    expect(nodo("tienda-ficticia:telefono").cae).toBe(true);
    expect(nodo("tienda-ficticia:email").cae).toBe(false);
    expect(nodo("tienda-ficticia").cae).toBe(false);
  });

  it("cada raíz sabe en qué ramas está su dato (sin contar las borradas)", () => {
    expect(nodo("dato:rostro").ramas.sort()).toEqual(["app-retratos-demo", "gimnasio-demo"]);
    expect(nodo("dato:telefono").ramas).not.toContain("tienda-ficticia");
  });

  it("al elegir una raíz se resaltan solo las hojas de ese dato y sus ramas", () => {
    const foco = relacionados(arbol, "dato:rostro")!;
    expect(foco).toContain("gimnasio-demo:rostro");
    expect(foco).toContain("app-retratos-demo");
    expect(foco).not.toContain("gimnasio-demo:dni");
    expect(foco).not.toContain("spokeo");
  });

  it("dibuja el camino tienda → broker → hoja y distingue lo consentido", () => {
    const aristas = new Map(arbol.aristas.map((a) => [a.id, a]));
    expect(aristas.has("tienda-ficticia->broker-demo")).toBe(true);
    expect(aristas.has("broker-demo->spokeo")).toBe(true);
    expect(aristas.get("grupo:finanzas->mercadopago")!.certeza).toBeNull();
    expect(aristas.get("grupo:articulo->google-busqueda")!.certeza).toBe("probable");
    expect(aristas.has("internet->grupo:finanzas")).toBe(true);
  });

  it("todo el árbol está conectado desde las raíces", () => {
    const alcanzados = new Set(arbol.nodos.filter((n) => n.nivel === "dato").map((n) => n.id));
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

  it("la integridad detecta un borrado de un dato que la empresa no tiene", () => {
    const roto = {
      ...datos,
      acciones: [...datos.acciones, { ...datos.acciones[0], id: "a-roto", hallazgo_id: "h-spokeo", datos: ["iris" as const] }],
    };
    expect(verificarIntegridad(catalogoDemo, roto)).toContain(
      "acción a-roto: pide borrar iris, pero el hallazgo no tiene ese dato",
    );
  });
});
