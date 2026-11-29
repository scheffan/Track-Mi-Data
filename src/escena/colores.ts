import type { EstadoVisual } from "../modelo/arbol";
import type { Familia } from "../modelo/datos";

/** Estado del pedido a cada empresa (color de la rama). */
export const COLOR_ESTADO: Record<EstadoVisual, string> = {
  sin_accion: "#39ff88",
  en_proceso: "#ffe14d",
  vencido: "#ff8a1f",
  rechazado: "#8f7bff",
  retenido: "#ff3355",
  asegurado: "#3ad7ff",
  parcial: "#7fffd4",
  desuscripto: "#a3b1ff",
  resuelto: "#5b6478",
};

export const ETIQUETA_ESTADO: Record<EstadoVisual, string> = {
  sin_accion: "Se puede borrar",
  en_proceso: "Pedido en curso",
  vencido: "Venció el plazo",
  rechazado: "Rechazado",
  retenido: "La ley obliga a guardarlo",
  asegurado: "Protegido",
  parcial: "Borrado en parte",
  desuscripto: "Desuscripto (sigue con tus datos)",
  resuelto: "Borrado",
};

/** Color de cada familia de datos (raíces y hojas). */
export const COLOR_FAMILIA: Record<Familia, string> = {
  identidad: "#d6c8ff",
  contacto: "#6ea8ff",
  finanzas: "#ffd166",
  biometrico: "#ff2bd6",
  actividad: "#b9fbc0",
  credenciales: "#f4a261",
};

export const COLOR_NUCLEO = "#ffffff";
export const COLOR_INTERNET = "#00e5ff";
export const COLOR_FONDO = "#04050b";
export const COLOR_APAGADO = "#5b6478";

/** Ramas podadas (te desuscribiste): grises, en el piso. */
export const COLOR_PODADA = "#8a94a8";
