/**
 * Prioridad de cada empresa: qué tan urgente es ocuparse de ella.
 * Suma la sensibilidad de los datos que tiene, el tipo de relación,
 * si llegaron por terceros o por una filtración, y si la cuenta está abandonada.
 */
import type { DatoExpuesto, Hallazgo } from "./esquemas";

export const PESO_DATO: Record<DatoExpuesto, number> = {
  rostro: 10,
  huella: 10,
  iris: 10,
  voz: 8,
  dni: 6,
  datos_financieros: 6,
  password: 5,
  direccion: 4,
  ubicacion: 4,
  cv: 4,
  telefono: 3,
  historial_compras: 3,
  fecha_nacimiento: 3,
  foto: 3,
  nombre: 2,
  publicaciones: 2,
  email: 1,
};

export type NivelPrioridad = "alta" | "media" | "baja";

export function puntaje(hallazgos: Hallazgo[], hoy: string): number {
  let total = 0;
  const datos = new Set(hallazgos.flatMap((h) => h.datos_expuestos));
  for (const d of datos) total += PESO_DATO[d];
  for (const h of hallazgos) {
    if (h.origen === "filtracion") total += 8;
    if (h.origen === "cedido") total += 4;
    if (h.relaciones?.includes("cuenta")) total += 3;
    if (h.relaciones?.includes("laboral")) total += 2;
    if (h.ultima_actividad && aniosEntre(h.ultima_actividad, hoy) >= 2) total += 3; // cuenta abandonada
  }
  return total;
}

export function nivel(p: number): NivelPrioridad {
  return p >= 18 ? "alta" : p >= 9 ? "media" : "baja";
}

function aniosEntre(desde: string, hasta: string): number {
  return (Date.parse(hasta) - Date.parse(desde)) / (365.25 * 24 * 3600 * 1000);
}
