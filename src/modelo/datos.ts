/**
 * Familias de datos personales. Cada raíz del árbol es un tipo de dato,
 * y su familia define el color con el que viaja hasta las hojas.
 */
import type { Categoria, DatoExpuesto } from "./esquemas";

/** Nombre de cada rama gruesa del árbol (una por categoría). */
export const NOMBRE_CATEGORIA: Record<Categoria, string> = {
  finanzas: "Finanzas",
  compras: "Compras",
  salud: "Salud",
  hogar: "Servicios del hogar",
  entretenimiento: "Juegos y entretenimiento",
  viajes: "Viajes y transporte",
  educacion: "Educación",
  estado: "Estado",
  servicio: "Servicios",
  cuenta_vieja: "Cuentas viejas",
  red_social: "Redes sociales",
  laboral: "Laboral",
  suscripcion: "Suscripciones",
  articulo: "Artículos y búsquedas",
  broker: "Data brokers",
  desconocida: "Otras cuentas",
};

/** Orden de las ramas gruesas en el árbol y en los filtros. */
export const ORDEN_CATEGORIAS: Categoria[] = [
  "finanzas", "salud", "estado", "compras", "hogar", "viajes", "entretenimiento", "educacion",
  "servicio", "cuenta_vieja", "red_social", "laboral", "suscripcion", "articulo", "broker", "desconocida",
];

/** Categorías con datos sensibles: suben la prioridad. */
export const EXTRA_PRIORIDAD_CATEGORIA: Partial<Record<Categoria, number>> = { salud: 8, finanzas: 2 };

export type Familia = "identidad" | "contacto" | "finanzas" | "biometrico" | "actividad" | "credenciales";

export const FAMILIA_DE: Record<DatoExpuesto, Familia> = {
  nombre: "identidad",
  dni: "identidad",
  fecha_nacimiento: "identidad",
  foto: "identidad",
  cv: "identidad",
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
  cv: "CV / datos laborales",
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
