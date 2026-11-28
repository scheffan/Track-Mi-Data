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

  it("raíces bajo el suelo; ramas y hojas por encima de 'internet'", () => {
    for (const n of arbol.nodos) {
      const y = pos.get(n.id)![1];
      if (n.nivel === "dato") expect(y).toBeLessThan(Y_SUELO);
      if (n.nivel === "rama" || n.nivel === "hoja") expect(y).toBeGreaterThan(POS_INTERNET[1]);
    }
  });

  const distancia = (a: number[], b: number[]) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

  it("raíces y ramas no quedan pegadas entre sí (distancia mínima 0,9)", () => {
    const lista = [...pos.entries()].filter(([id]) => arbol.nodos.find((n) => n.id === id)!.nivel !== "hoja");
    for (let i = 0; i < lista.length; i++) {
      for (let j = i + 1; j < lista.length; j++) {
        expect(distancia(lista[i][1], lista[j][1]), `${lista[i][0]} y ${lista[j][0]}`).toBeGreaterThan(0.9);
      }
    }
  });

  it("las hojas no se superponen (distancia mínima 0,25)", () => {
    const hojas = [...pos.entries()].filter(([id]) => arbol.nodos.find((n) => n.id === id)!.nivel === "hoja");
    for (let i = 0; i < hojas.length; i++) {
      for (let j = i + 1; j < hojas.length; j++) {
        expect(distancia(hojas[i][1], hojas[j][1]), `${hojas[i][0]} y ${hojas[j][0]}`).toBeGreaterThan(0.25);
      }
    }
  });

  it("es determinística: los mismos datos dan las mismas posiciones", () => {
    expect([...disponer(arbol).entries()]).toEqual([...pos.entries()]);
  });
});

describe("Simulación de borrado (demo)", () => {
  it("borrar todo hace caer la rama y todo su follaje", () => {
    const r = simularBorrado(catalogo, datos, "spokeo", "2026-11-28");
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const nodos = construirArbol(catalogo, r.datos).nodos.filter((x) => x.entidad_id === "spokeo");
    expect(nodos.every((n) => n.cae)).toBe(true);
  });

  it("borrar una hoja deja el resto del follaje", () => {
    const r = simularBorrado(catalogo, datos, "gimnasio-demo", "2026-11-28", ["huella"]);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const a = construirArbol(catalogo, r.datos);
    const n = (id: string) => a.nodos.find((x) => x.id === id)!;
    expect(n("gimnasio-demo:huella").cae).toBe(true);
    expect(n("gimnasio-demo:rostro").cae).toBe(false);
    expect(n("gimnasio-demo").estado).toBe("parcial");
    expect(n("dato:huella").ramas).toEqual([]);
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
