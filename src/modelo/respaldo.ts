/**
 * Respaldo e informe de pedidos.
 *
 * Todo vive en tu navegador (localStorage): recargar la página no borra nada, pero sí borrar los datos
 * del navegador o cambiar de computadora. Por eso:
 *  - Respaldo (.json): todo tu árbol con el historial de bajas y pedidos de borrado. Se vuelve a importar.
 *  - Informe (.csv): planilla legible (Excel, Google Sheets) con cada pedido, fechas y plazos. Sirve
 *    como constancia si tenés que reclamar ante la autoridad de datos personales (AAIP en Argentina).
 */
import type { Accion } from "./esquemas";
import type { MiArbolGuardado } from "./miArbol";
import { corta, estadoBaja, estadoBorrado } from "./poda";

export const TIPO_RESPALDO = "track-mi-data/respaldo";

export interface Respaldo {
  tipo: typeof TIPO_RESPALDO;
  version: 1;
  exportado: string;
  arbol: MiArbolGuardado;
}

export function armarRespaldo(arbol: MiArbolGuardado, hoy: string): Respaldo {
  return { tipo: TIPO_RESPALDO, version: 1, exportado: hoy, arbol };
}

/** Lee un respaldo. Devuelve un mensaje de error en lenguaje claro si el archivo no sirve. */
export function leerRespaldo(texto: string): { ok: true; arbol: MiArbolGuardado } | { ok: false; motivo: string } {
  let crudo: unknown;
  try {
    crudo = JSON.parse(texto);
  } catch {
    return { ok: false, motivo: "El archivo no es un respaldo de Track-Mi-Data (no es JSON)." };
  }
  const r = crudo as Partial<Respaldo>;
  if (r?.tipo !== TIPO_RESPALDO || r.version !== 1) return { ok: false, motivo: "El archivo no es un respaldo de Track-Mi-Data." };
  const a = r.arbol;
  if (!a || a.version !== 1 || typeof a.email !== "string" || !Array.isArray(a.remitentes) || !Array.isArray(a.acciones) || !Array.isArray(a.descartadas)) {
    return { ok: false, motivo: "El respaldo está incompleto o dañado." };
  }
  return { ok: true, arbol: a };
}

/**
 * Une un respaldo con lo que ya hay: no se pierde ningún pedido de ninguno de los dos.
 * Los remitentes salen del escaneo más nuevo. Si son cuentas distintas, gana el respaldo.
 */
export function unirRespaldo(actual: MiArbolGuardado | null, importado: MiArbolGuardado): MiArbolGuardado {
  if (!actual || actual.email !== importado.email) return importado;
  const acciones = new Map<string, Accion>();
  for (const a of [...importado.acciones, ...actual.acciones]) acciones.set(a.id, a);
  const masNuevo = actual.fecha >= importado.fecha ? actual : importado;
  return {
    ...masNuevo,
    acciones: [...acciones.values()],
    descartadas: [...new Set([...actual.descartadas, ...importado.descartadas])],
    categorias: { ...importado.categorias, ...actual.categorias },
    cartas: masNuevo.cartas ?? actual.cartas ?? importado.cartas,
  };
}

export interface FilaInforme {
  empresa: string;
  dominio: string;
  acciones: Accion[];
}

const ESTADO_BAJA: Record<string, string> = {
  ninguna: "",
  esperando: "Esperando (48 h)",
  verificada: "Verificada: no volvió a mandar publicidad",
  sigue_escribiendo: "No cumplió: siguió mandando publicidad",
  resuscripcion: "Te volviste a suscribir",
};
const ESTADO_BORRADO: Record<string, string> = {
  ninguno: "",
  enviado: "Carta enviada, esperando respuesta",
  vencido: "Venció el plazo sin respuesta",
  rechazado: "Rechazado por la empresa",
  rebotado: "La carta rebotó (dirección inexistente)",
  confirmado: "Borrado confirmado por la empresa",
};

const celda = (v: string) => (/[",\n;]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
const fecha = (f: string | null | undefined) => (f ? f.split("-").reverse().join("/") : "");

/** Informe en CSV: una fila por empresa con algún pedido. Abre directo en Excel o Google Sheets. */
export function informeCsv(filas: FilaInforme[], email: string, hoy: string): string {
  const encabezado = ["Empresa", "Dominio", "Baja pedida", "Estado de la baja", "Detalle", "Borrado pedido", "Vence", "Estado del borrado"];
  const lineas = filas
    .filter((f) => f.acciones.some((a) => a.fecha_envio))
    .sort((a, b) => a.empresa.localeCompare(b.empresa))
    .map((f) => {
      const baja = estadoBaja(f.acciones);
      const borrado = estadoBorrado(f.acciones);
      const reclamo = f.acciones.filter((a) => a.tipo !== "baja_newsletter" && a.fecha_envio).sort((a, b) => (b.fecha_envio ?? "").localeCompare(a.fecha_envio ?? ""))[0];
      return [
        f.empresa,
        f.dominio,
        baja.tipo === "ninguna" ? "" : fecha(baja.fecha),
        ESTADO_BAJA[baja.tipo],
        baja.tipo === "verificada" || baja.tipo === "sigue_escribiendo" || baja.tipo === "resuscripcion" ? baja.detalle : "",
        borrado.tipo === "ninguno" ? "" : fecha(borrado.fecha),
        fecha(reclamo?.vence_el),
        ESTADO_BORRADO[borrado.tipo],
      ];
    });
  const titulo = [`Track-Mi-Data · pedidos de ${email} · generado el ${corta(hoy)}/${hoy.slice(0, 4)}`];
  // BOM para que Excel lea bien los acentos.
  return "﻿" + [titulo, encabezado, ...lineas].map((l) => l.map(celda).join(",")).join("\r\n") + "\r\n";
}

/** Descarga un texto como archivo, sin servidor. */
export function descargar(nombre: string, contenido: string, tipo: string): void {
  const url = URL.createObjectURL(new Blob([contenido], { type: tipo }));
  const a = document.createElement("a");
  a.href = url;
  a.download = nombre;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
