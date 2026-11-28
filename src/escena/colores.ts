import type { EstadoVisual, NivelNodo } from "../modelo/arbol";

/** Semáforo neón. Los colores se usan sin tone mapping para que el resplandor los tome. */
export const COLOR_ESTADO: Record<EstadoVisual, string> = {
  sin_accion: "#39ff88",
  en_proceso: "#ffe14d",
  vencido: "#ff8a1f",
  rechazado: "#b26bff",
  retenido: "#ff3355",
  asegurado: "#3ad7ff",
  resuelto: "#5b6478",
};

export const ETIQUETA_ESTADO: Record<EstadoVisual, string> = {
  sin_accion: "Se puede borrar",
  en_proceso: "Pedido en curso",
  vencido: "Venció el plazo",
  rechazado: "Rechazado",
  retenido: "La ley obliga a guardarlo",
  asegurado: "Protegido",
  resuelto: "Borrado",
};

export const COLOR_NUCLEO = "#ffffff";
export const COLOR_INTERNET = "#00e5ff";
export const COLOR_FONDO = "#04050b";

export function colorNodo(nivel: NivelNodo, estado: EstadoVisual, esInternet: boolean): string {
  if (nivel === "nucleo") return COLOR_NUCLEO;
  if (esInternet) return COLOR_INTERNET;
  return COLOR_ESTADO[estado];
}
