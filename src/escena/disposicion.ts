/**
 * Calcula dónde va cada nodo en el espacio 3D. Es una función pura (sin Three.js),
 * así que se puede testear y la escena solo la consume.
 *
 *     ramas (empresas) con su follaje, en filas que se abren desde cada rama gruesa
 *              \    |    /
 *       ramas gruesas (Finanzas, Suscripciones, Laboral…)
 *                \  |  /
 *               Internet
 *                  │
 *   suelo ─────── Vos ───────
 *        raíces (tus datos, agrupados por familia)
 *
 * El ángulo que ocupa cada rama gruesa es proporcional a cuántas empresas muestra:
 * una rama abierta con 100 empresas tiene lugar; las cerradas ocupan poco.
 */
import { ID_PODADAS, type Arbol, type Nodo } from "../modelo/arbol";
import { ORDEN_FAMILIAS } from "../modelo/datos";

export type Vec3 = [number, number, number];

export const Y_SUELO = 0;
export const POS_NUCLEO: Vec3 = [0, Y_SUELO, 0];
export const POS_INTERNET: Vec3 = [0, 5, 0];
/** Montón de ramas podadas: en el piso, al costado y lejos de las raíces, para no estorbar. */
export const POS_PODADAS: Vec3 = [-9, Y_SUELO + 0.25, 6];

const ORDEN_CATEGORIAS = [
  "finanzas", "estado", "servicio", "cuenta_vieja", "red_social", "laboral", "suscripcion", "articulo", "broker", "desconocida",
];
const porId = (a: Nodo, b: Nodo) => a.id.localeCompare(b.id);
const porPrioridad = (a: Nodo, b: Nodo) => b.prioridad - a.prioridad || porId(a, b);

const RADIO_GRUPO = 3.2;
const Y_GRUPO = 6.2;
const RADIO_PRIMERA_FILA = 6;
const SEPARACION_FILAS = 1.4;
const SEPARACION_RAMAS = 1.15;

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

  // Ramas gruesas: cada una ocupa un ángulo proporcional a las empresas que muestra.
  const grupos = de("grupo").filter((g) => g.id !== ID_PODADAS).sort(
    (a, b) => ORDEN_CATEGORIAS.indexOf(a.categoria ?? "") - ORDEN_CATEGORIAS.indexOf(b.categoria ?? ""),
  );
  const ramas = de("rama");
  const ramasDe = new Map(grupos.map((g) => [g.id, ramas.filter((r) => r.grupo === g.id).sort(porPrioridad)]));
  const peso = (g: Nodo) => 1 + (ramasDe.get(g.id)?.length ?? 0);
  const pesoTotal = grupos.reduce((s, g) => s + peso(g), 0) || 1;

  let inicio = 0.3;
  grupos.forEach((g, indice) => {
    const ancho = (peso(g) / pesoTotal) * Math.PI * 2;
    const centro = inicio + ancho / 2;
    // Alturas alternadas para que los nombres de las ramas gruesas vecinas no se pisen.
    const yGrupo = Y_GRUPO + (indice % 2) * 0.7;
    pos.set(g.id, [Math.cos(centro) * RADIO_GRUPO, yGrupo, Math.sin(centro) * RADIO_GRUPO]);

    // Empresas en filas que se abren hacia afuera y hacia arriba, las más críticas primero.
    const lista = ramasDe.get(g.id) ?? [];
    let i = 0;
    for (let fila = 0; i < lista.length; fila++) {
      const radio = RADIO_PRIMERA_FILA + fila * SEPARACION_FILAS;
      // Se deja media separación libre a cada lado para no pegarse a la rama gruesa vecina.
      const util = Math.max(0, ancho - SEPARACION_RAMAS / radio);
      const porFila = Math.max(1, Math.floor((util * radio) / SEPARACION_RAMAS) + 1);
      const enEstaFila = Math.min(porFila, lista.length - i);
      for (let k = 0; k < enEstaFila; k++, i++) {
        const a = enEstaFila === 1 ? centro : centro - util / 2 + (util * k) / (enEstaFila - 1);
        const y = yGrupo + 1.2 + fila * 0.9 + (k % 2) * 0.25;
        pos.set(lista[i].id, [Math.cos(a) * radio, y, Math.sin(a) * radio]);
      }
    }
    inicio += ancho;
  });

  // Ramas podadas: tiradas en el piso alrededor del montón, en espiral, sin follaje.
  if (arbol.nodos.some((n) => n.id === ID_PODADAS)) {
    pos.set(ID_PODADAS, POS_PODADAS);
    ramas.filter((r) => r.grupo === ID_PODADAS).sort(porId).forEach((r, k) => {
      const a = k * 2.39996; // ángulo áureo: reparte parejo sin pisarse
      const radio = 0.9 + 0.38 * Math.sqrt(k);
      pos.set(r.id, [POS_PODADAS[0] + Math.cos(a) * radio, Y_SUELO + 0.12, POS_PODADAS[2] + Math.sin(a) * radio]);
    });
  }

  // Follaje: las hojas de cada rama forman un racimo chico, hacia afuera y arriba de su rama.
  for (const rama of ramas) {
    const p = pos.get(rama.id);
    if (!p) continue;
    const [rx, ry, rz] = p;
    const largo = Math.hypot(rx, rz) || 1;
    const hojas = de("hoja").filter((h) => h.entidad_id === rama.id).sort(porId);
    const radio = 0.26 + hojas.length * 0.03;
    const centro: Vec3 = [rx + (rx / largo) * (radio + 0.18), ry + 0.3, rz + (rz / largo) * (radio + 0.18)];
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
