/**
 * Familias de datos personales. Cada raíz del árbol es un tipo de dato,
 * y su familia define el color con el que viaja hasta las hojas.
 */
import type { DatoExpuesto } from "./esquemas";

export type Familia = "identidad" | "contacto" | "finanzas" | "biometrico" | "actividad" | "credenciales";

export const FAMILIA_DE: Record<DatoExpuesto, Familia> = {
  nombre: "identidad",
  dni: "identidad",
  fecha_nacimiento: "identidad",
  foto: "identidad",
  email: "contacto",
  telefono: "contacto",
  direccion: "contacto",
  datos_financieros: "finanzas",
  historial_compras: "finanzas",
  rostro: "biometrico",
  huella: "biometrico",
  iris: "biometrico",
  voz: "biometrico",
  ubicacion: "actividad",
  publicaciones: "actividad",
  password: "credenciales",
};

export const ORDEN_FAMILIAS: Familia[] = [
  "identidad",
  "contacto",
  "finanzas",
  "biometrico",
  "actividad",
  "credenciales",
];

export const NOMBRE_FAMILIA: Record<Familia, string> = {
  identidad: "Identidad",
  contacto: "Contacto",
  finanzas: "Finanzas",
  biometrico: "Biométricos",
  actividad: "Actividad",
  credenciales: "Contraseñas",
};

export const NOMBRE_DATO: Record<DatoExpuesto, string> = {
  nombre: "Nombre",
  dni: "DNI",
  fecha_nacimiento: "Fecha de nacimiento",
  foto: "Foto",
  email: "Mail",
  telefono: "Teléfono",
  direccion: "Domicilio",
  datos_financieros: "Datos bancarios",
  historial_compras: "Compras",
  rostro: "Rostro",
  huella: "Huella dactilar",
  iris: "Iris",
  voz: "Voz",
  ubicacion: "Ubicación",
  publicaciones: "Publicaciones",
  password: "Contraseña",
};

export function esBiometrico(d: DatoExpuesto): boolean {
  return FAMILIA_DE[d] === "biometrico";
}
