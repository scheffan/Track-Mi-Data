/**
 * Calcula dónde va cada nodo en el espacio 3D. Es una función pura (sin Three.js),
 * así que se puede testear y la escena solo la consume.
 *
 *            copa (media esfera, por categoría)
 *                 ·  ·  ·  ·
 *                   Internet
 *                     │  ← intermediarios pegados al tronco
 *   suelo ─────────── Vos ───────────
 *            raíces (círculo, por categoría)
 */
import type { Categoria } from "../modelo/esquemas";
import type { Arbol, Nodo } from "../modelo/arbol";

export type Vec3 = [number, number, number];

export const Y_SUELO = 0;
export const POS_NUCLEO: Vec3 = [0, Y_SUELO, 0];
export const POS_INTERNET: Vec3 = [0, 6, 0];
const CENTRO_COPA: Vec3 = [0, 8.5, 0];
const RADIO_COPA = 5.2;

/** Orden fijo de categorías alrededor del eje: cada una ocupa una porción del círculo. */
const ORDEN_CATEGORIAS: Categoria[] = [
  "finanzas",
  "estado",
  "servicio",
  "cuenta_vieja",
  "red_social",
  "articulo",
  "broker",
];
/**
 * Reparte el círculo solo entre las categorías presentes en ese nivel,
 * para que la copa y las raíces queden parejas aunque haya pocas categorías.
 */
function anguloEnSector(
  presentes: (Categoria | null)[],
  categoria: Categoria | null,
  indice: number,
  total: number,
  giro = 0,
): number {
  const sectorAncho = (Math.PI * 2) / Math.max(1, presentes.length);
  const sector = Math.max(0, presentes.indexOf(categoria));
  const margen = sectorAncho * 0.12;
  const ancho = sectorAncho - margen * 2;
  const paso = total > 1 ? ancho / (total - 1) : 0;
  const inicio = sector * sectorAncho + margen + (total > 1 ? 0 : ancho / 2);
  return giro + inicio + paso * indice;
}

function categoriasPresentes(grupos: Map<Categoria | null, Nodo[]>): (Categoria | null)[] {
  return [...grupos.keys()].sort(
    (a, b) => ORDEN_CATEGORIAS.indexOf(a ?? "servicio") - ORDEN_CATEGORIAS.indexOf(b ?? "servicio"),
  );
}

function agrupar(nodos: Nodo[]): Map<Categoria | null, Nodo[]> {
  const grupos = new Map<Categoria | null, Nodo[]>();
  for (const n of [...nodos].sort((a, b) => a.id.localeCompare(b.id))) {
    const lista = grupos.get(n.categoria) ?? [];
    lista.push(n);
    grupos.set(n.categoria, lista);
  }
  return grupos;
}

export function disponer(arbol: Arbol): Map<string, Vec3> {
  const pos = new Map<string, Vec3>();
  const porNivel = (nivel: Nodo["nivel"]) => arbol.nodos.filter((n) => n.nivel === nivel);

  for (const n of porNivel("nucleo")) pos.set(n.id, POS_NUCLEO);

  // Raíces: debajo del suelo, alternando dos anillos para que no se pisen.
  const raices = agrupar(porNivel("raiz"));
  const catRaices = categoriasPresentes(raices);
  for (const [categoria, nodos] of raices) {
    nodos.forEach((n, i) => {
      const a = anguloEnSector(catRaices, categoria, i, nodos.length);
      const radio = i % 2 === 0 ? 3.2 : 4.6;
      const y = i % 2 === 0 ? -2.4 : -3.6;
      pos.set(n.id, [Math.cos(a) * radio, y, Math.sin(a) * radio]);
    });
  }

  // Tronco: "internet" arriba de la columna; intermediarios alrededor, a media altura.
  const intermediarios = porNivel("tronco").filter((n) => n.entidad_id !== null);
  for (const n of porNivel("tronco")) if (n.entidad_id === null) pos.set(n.id, POS_INTERNET);
  intermediarios
    .sort((a, b) => a.id.localeCompare(b.id))
    .forEach((n, i) => {
      const a = (i / Math.max(1, intermediarios.length)) * Math.PI * 2 + 0.6;
      pos.set(n.id, [Math.cos(a) * 1.1, 4 - (i % 2) * 0.6, Math.sin(a) * 1.1]);
    });

  // Copa: media esfera; la inclinación alterna para dar volumen.
  const hojas = agrupar(porNivel("hoja"));
  const catHojas = categoriasPresentes(hojas);
  for (const [categoria, nodos] of hojas) {
    nodos.forEach((n, i) => {
      const azimut = anguloEnSector(catHojas, categoria, i, nodos.length, Math.PI / 5);
      const polar = [0.55, 0.95, 1.25][i % 3]; // radianes desde la vertical
      const [cx, cy, cz] = CENTRO_COPA;
      pos.set(n.id, [
        cx + RADIO_COPA * Math.sin(polar) * Math.cos(azimut),
        cy + RADIO_COPA * Math.cos(polar) * 0.75,
        cz + RADIO_COPA * Math.sin(polar) * Math.sin(azimut),
      ]);
    });
  }

  return pos;
}

/** Donde queda una hoja caída: sobre el suelo, debajo de su lugar en la copa. */
export function posicionCaida([x, , z]: Vec3): Vec3 {
  return [x * 0.85, Y_SUELO + 0.08, z * 0.85];
}

/**
 * Puntos de control de la curva entre dos nodos (Bézier cúbica).
 * Las curvas se acercan al eje central para que el conjunto parezca un árbol.
 */
export function controlesCurva(a: Vec3, b: Vec3): [Vec3, Vec3] {
  const dy = b[1] - a[1];
  return [
    [a[0] * 0.35, a[1] + dy * 0.5, a[2] * 0.35],
    [b[0] * 0.45, a[1] + dy * 0.65, b[2] * 0.45],
  ];
}
