/**
 * Calcula dónde va cada nodo en el espacio 3D. Es una función pura (sin Three.js),
 * así que se puede testear y la escena solo la consume.
 *
 *        ramas (empresas) con su follaje (tus datos en cada una)
 *              \    |    /
 *               Internet
 *                  │        ← intermediarios cerca del tronco
 *   suelo ─────── Vos ───────
 *        raíces (tus datos, agrupados por familia)
 */
import type { Arbol, Nodo } from "../modelo/arbol";
import { ORDEN_FAMILIAS } from "../modelo/datos";

export type Vec3 = [number, number, number];

export const Y_SUELO = 0;
export const POS_NUCLEO: Vec3 = [0, Y_SUELO, 0];
export const POS_INTERNET: Vec3 = [0, 5, 0];

const ORDEN_CATEGORIAS = ["finanzas", "estado", "servicio", "cuenta_vieja", "red_social", "articulo", "broker"];
const porId = (a: Nodo, b: Nodo) => a.id.localeCompare(b.id);

/** Reparte nodos alrededor del eje, en un anillo, en el orden dado. */
function anillo(nodos: Nodo[], radio: number, y: number, giro: number, pos: Map<string, Vec3>, ondula = 0) {
  nodos.forEach((n, i) => {
    const a = giro + (i / Math.max(1, nodos.length)) * Math.PI * 2;
    const yy = y + (i % 2 === 0 ? 0 : ondula);
    pos.set(n.id, [Math.cos(a) * radio, yy, Math.sin(a) * radio]);
  });
}

/** Puntos repartidos de forma pareja sobre una esfera (espiral de Fibonacci). */
function fibonacci(k: number, total: number): Vec3 {
  if (total === 1) return [0, 1, 0];
  const y = 1 - (k / (total - 1)) * 2;
  const r = Math.sqrt(1 - y * y);
  const a = k * Math.PI * (3 - Math.sqrt(5));
  return [Math.cos(a) * r, y, Math.sin(a) * r];
}

export function disponer(arbol: Arbol): Map<string, Vec3> {
  const pos = new Map<string, Vec3>();
  const de = (nivel: Nodo["nivel"]) => arbol.nodos.filter((n) => n.nivel === nivel);

  pos.set("vos", POS_NUCLEO);
  pos.set("internet", POS_INTERNET);

  // Raíces: ordenadas por familia, en dos anillos bajo el suelo.
  const raices = de("dato").sort(
    (a, b) => ORDEN_FAMILIAS.indexOf(a.familia!) - ORDEN_FAMILIAS.indexOf(b.familia!) || porId(a, b),
  );
  raices.forEach((n, i) => {
    const a = (i / raices.length) * Math.PI * 2;
    const radio = i % 2 === 0 ? 2.8 : 4.2;
    const y = i % 2 === 0 ? -2 : -3.1;
    pos.set(n.id, [Math.cos(a) * radio, y, Math.sin(a) * radio]);
  });

  // Ramas en tres anillos: intermediarios (cerca del tronco), las que diste vos y las que llegaron por terceros.
  const ordenRama = (a: Nodo, b: Nodo) =>
    ORDEN_CATEGORIAS.indexOf(a.categoria ?? "") - ORDEN_CATEGORIAS.indexOf(b.categoria ?? "") || porId(a, b);
  const salientes = new Set(arbol.aristas.filter((a) => a.tipo === "flujo").map((a) => a.desde));
  const ramas = de("rama");
  const intermediarios = ramas.filter((r) => !r.consentida && salientes.has(r.id)).sort(porId);
  const propias = ramas.filter((r) => r.consentida).sort(ordenRama);
  const ajenas = ramas.filter((r) => !r.consentida && !salientes.has(r.id)).sort(ordenRama);
  anillo(intermediarios, 1.7, 6.3, 0.4, pos);
  anillo(propias, 5.4, 6.6, 0.2, pos, 1.1);
  anillo(ajenas, 7.6, 9.6, 0.55, pos, 1.2);

  // Follaje: las hojas de cada rama forman un racimo hacia afuera y arriba de su rama.
  for (const rama of ramas) {
    const [rx, ry, rz] = pos.get(rama.id)!;
    const largo = Math.hypot(rx, rz) || 1;
    const centro: Vec3 = [rx + (rx / largo) * 0.75, ry + 0.55, rz + (rz / largo) * 0.75];
    const hojas = de("hoja").filter((h) => h.entidad_id === rama.id).sort(porId);
    const radio = 0.42 + hojas.length * 0.05;
    hojas.forEach((h, k) => {
      const [fx, fy, fz] = fibonacci(k, hojas.length);
      pos.set(h.id, [centro[0] + fx * radio, centro[1] + fy * radio, centro[2] + fz * radio]);
    });
  }

  return pos;
}

/** Donde queda un nodo caído: sobre el suelo, debajo de su lugar original. */
export function posicionCaida([x, , z]: Vec3): Vec3 {
  return [x * 0.9, Y_SUELO + 0.06, z * 0.9];
}

/**
 * Puntos de control de la curva entre dos nodos (Bézier cúbica).
 * Las curvas se acercan al eje central para que el conjunto parezca un árbol.
 */
export function controlesCurva(a: Vec3, b: Vec3): [Vec3, Vec3] {
  const dy = b[1] - a[1];
  return [
    [a[0] * 0.35, a[1] + dy * 0.5, a[2] * 0.35],
    [b[0] * 0.55, a[1] + dy * 0.7, b[2] * 0.55],
  ];
}
