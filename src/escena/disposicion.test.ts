import { describe, expect, it } from "vitest";
import { cargarCatalogo, cargarDatasetFicticio } from "../modelo/catalogo";
import { construirArbol } from "../modelo/arbol";
import { simularBorrado } from "../modelo/simulacion";
import { disponer, POS_INTERNET, POS_NUCLEO, Y_SUELO } from "./disposicion";

const catalogo = cargarCatalogo(true);
const datos = cargarDatasetFicticio();
const arbol = construirArbol(catalogo, datos);
const pos = disponer(arbol);

describe("Disposición en el espacio", () => {
  it("le da posición a todos los nodos", () => {
    expect(pos.size).toBe(arbol.nodos.length);
  });

  it("pone a 'vos' en el suelo e 'internet' arriba del tronco", () => {
    expect(pos.get("vos")).toEqual(POS_NUCLEO);
    expect(pos.get("internet")).toEqual(POS_INTERNET);
  });

  it("raíces abajo del suelo, intermediarios en el tronco y hojas en la copa", () => {
    for (const n of arbol.nodos) {
      const y = pos.get(n.id)![1];
      if (n.nivel === "raiz") expect(y).toBeLessThan(Y_SUELO);
      if (n.nivel === "tronco" && n.entidad_id) {
        expect(y).toBeGreaterThan(Y_SUELO);
        expect(y).toBeLessThan(POS_INTERNET[1]);
      }
      if (n.nivel === "hoja") expect(y).toBeGreaterThan(POS_INTERNET[1]);
    }
  });

  it("ningún par de nodos queda pegado (distancia mínima 0,6)", () => {
    const lista = [...pos.entries()];
    for (let i = 0; i < lista.length; i++) {
      for (let j = i + 1; j < lista.length; j++) {
        const [a, b] = [lista[i][1], lista[j][1]];
        const d = Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
        expect(d, `${lista[i][0]} y ${lista[j][0]}`).toBeGreaterThan(0.6);
      }
    }
  });

  it("es determinística: los mismos datos dan las mismas posiciones", () => {
    expect([...disponer(arbol).entries()]).toEqual([...pos.entries()]);
  });
});

describe("Simulación de borrado (demo)", () => {
  it("hace caer la hoja de un broker", () => {
    const r = simularBorrado(catalogo, datos, "spokeo", "2026-11-28");
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const n = construirArbol(catalogo, r.datos).nodos.find((x) => x.id === "spokeo")!;
    expect(n.cae).toBe(true);
  });

  it("no deja borrar lo que la ley obliga a guardar", () => {
    const r = simularBorrado(catalogo, datos, "arca", "2026-11-28");
    expect(r.ok).toBe(false);
  });

  it("no modifica los datos originales", () => {
    const antes = JSON.stringify(datos);
    simularBorrado(catalogo, datos, "spokeo", "2026-11-28");
    expect(JSON.stringify(datos)).toBe(antes);
  });
});
