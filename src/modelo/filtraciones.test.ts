import { describe, expect, it } from "vitest";
import { agruparPorDominio, aplicarFiltraciones, EXTRA_FILTRACION, filasDesdeHibp, type FilaFiltracion } from "./filtraciones";
import { buscarExacto, indexarFiltraciones } from "./fuentes";
import { construirArbol } from "./arbol";
import { cargarCatalogo, cargarDatasetFicticio } from "./catalogo";

const FILAS: FilaFiltracion[] = [
  ["Ejemplo", "Ejemplo", "ejemplo.com", "2019-05-01", 1500000, ["Email addresses", "Passwords"], 1],
  ["Ejemplo2021", "Ejemplo (2021)", "ejemplo.com", "2021-02-10", 2000, ["Email addresses", "Phone numbers"], 0],
  ["Otra", "Otra", "otra.com.ar", "2020-01-01", 10, ["Names"], 1],
];

describe("filtraciones (Have I Been Pwned)", () => {
  it("agrupa por dominio, traduce los datos y marca las graves", () => {
    const [[, ejemplo]] = agruparPorDominio(FILAS);
    expect(ejemplo.map((f) => f.id)).toEqual(["Ejemplo2021", "Ejemplo"]);
    expect(ejemplo[1].datos).toEqual(["mails", "contraseñas"]);
    expect(ejemplo[1].grave).toBe(true);
    expect(ejemplo[0].grave).toBe(false);
  });

  it("busca solo por dominio exacto o su base: no confunde empresas parecidas", () => {
    const indice = indexarFiltraciones(FILAS);
    expect(buscarExacto(indice, "news.ejemplo.com")?.length).toBe(2);
    expect(buscarExacto(indice, "ejemplomail.com")).toBeNull();
    expect(buscarExacto(indice, "otra.com.ar")?.[0].titulo).toBe("Otra");
  });

  it("sube la prioridad de la empresa y de su rama gruesa", () => {
    const arbol = construirArbol(cargarCatalogo(true), cargarDatasetFicticio(), "2026-11-28");
    const rama = arbol.nodos.find((n) => n.nivel === "rama" && n.dominio)!;
    const conFiltracion = aplicarFiltraciones(arbol, (d) => d === rama.dominio);
    const despues = conFiltracion.nodos.find((n) => n.id === rama.id)!;
    expect(despues.prioridad).toBe(rama.prioridad + EXTRA_FILTRACION);
    const grupo = conFiltracion.nodos.find((n) => n.id === rama.grupo)!;
    expect(grupo.prioridad).toBeGreaterThanOrEqual(despues.prioridad);
    expect(aplicarFiltraciones(arbol, () => false)).toBe(arbol);
  });

  it("convierte la respuesta de HIBP y deja afuera lo que no es una filtración de empresa", () => {
    const base = { BreachDate: "2020-01-01", PwnCount: 5, DataClasses: ["Email addresses"], IsVerified: true };
    const filas = filasDesdeHibp([
      { ...base, Name: "Buena", Title: "Buena", Domain: "Buena.com" },
      { ...base, Name: "SinDominio", Title: "Sin dominio", Domain: "" },
      { ...base, Name: "Spam", Title: "Spam", Domain: "spam.com", IsSpamList: true },
      { ...base, Name: "Sensible", Title: "Sensible", Domain: "adultos.com", IsSensitive: true },
      { ...base, Name: "Falsa", Title: "Falsa", Domain: "falsa.com", IsFabricated: true },
    ]);
    expect(filas).toEqual([["Buena", "Buena", "buena.com", "2020-01-01", 5, ["Email addresses"], 1]]);
  });
});
