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
  contacto: "#ff9f43", // naranja: que no se confunda con el celeste de las ramas
  finanzas: "#ffd166",
  biometrico: "#ff2bd6",
  actividad: "#b9fbc0",
  credenciales: "#ff6b6b",
};

export const COLOR_NUCLEO = "#ffffff";
export const COLOR_INTERNET = "#00e5ff";
export const COLOR_FONDO = "#04050b";
export const COLOR_APAGADO = "#5b6478";

/** Árbol seco (podadas): tronco y ramas gruesas grises. */
export const COLOR_PODADA = "#8a94a8";
/** Hojas en el árbol seco: tus datos que la empresa todavía tiene, apagados. */
export const COLOR_HOJA_SECA = "#6b7385";

/** Color de cada empresa en el árbol seco: en qué está el pedido de borrado. */
export const COLOR_BORRADO = {
  ninguno: "#a8b0c0", // todavía tiene tus datos y no pediste nada
  enviado: "#ffe14d", // carta enviada, esperando
  respondio: "#3ad7ff", // respondió: revisá qué dijo
  vencido: "#ff8a1f", // venció sin respuesta: reclamar
  rechazado: "#8f7bff",
  rebotado: "#ff5c7a", // la carta rebotó: probar otra dirección
  confirmado: "#5b6478", // borrado: rama pelada
} as const;

export const ETIQUETA_BORRADO = {
  ninguno: "Todavía tiene tus datos",
  enviado: "Carta enviada",
  respondio: "Respondió: revisá",
  vencido: "Venció: reclamar",
  rechazado: "Rechazado",
  rebotado: "Rebotó: otra dirección",
  confirmado: "Borrado",
} as const;
