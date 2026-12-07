/**
 * Seguimiento: en qué quedó cada empresa a la que le hiciste algo, en dos columnas bien separadas:
 *  - Mails (baja): se puede verificar solo, por el silencio.
 *  - Datos (borrado): solo se confirma cuando la empresa responde que borró.
 * Y qué falta hacer con cada una.
 */
import type { Nodo } from "./arbol";
import type { EstadoBaja, EstadoBorrado } from "./poda";

export type Falta =
  | "reintentar_baja" // siguió escribiendo o te volviste a suscribir
  | "otra_direccion" // la carta rebotó
  | "revisar_respuesta" // respondió: abrir y contar qué dijo
  | "denunciar" // venció el plazo o lo rechazó
  | "pedir_borrado" // cortaste los mails pero todavía tiene tus datos
  | "esperar" // hay un plazo corriendo
  | "nada"; // borrado confirmado

export type Grupo = "falta" | "esperando" | "listo";

export interface FilaSeguimiento {
  id: string;
  etiqueta: string;
  podada: boolean;
  baja: EstadoBaja;
  borrado: EstadoBorrado;
  falta: Falta;
  grupo: Grupo;
}

export const TEXTO_FALTA: Record<Falta, string> = {
  reintentar_baja: "Desuscribir de nuevo",
  otra_direccion: "Probar otra dirección",
  revisar_respuesta: "Ver qué respondió",
  denunciar: "Reclamar o denunciar",
  pedir_borrado: "Pedir borrado",
  esperar: "Esperar",
  nada: "Listo",
};

export function queFalta(baja: EstadoBaja, borrado: EstadoBorrado): Falta {
  if (baja.tipo === "sigue_escribiendo" || baja.tipo === "resuscripcion") return "reintentar_baja";
  if (borrado.tipo === "rebotado") return "otra_direccion";
  if (borrado.tipo === "respondio") return "revisar_respuesta";
  if (borrado.tipo === "vencido" || borrado.tipo === "rechazado") return "denunciar";
  if (borrado.tipo === "confirmado") return "nada";
  if (borrado.tipo === "enviado") return "esperar";
  return "pedir_borrado"; // borrado "ninguno": aunque ya no te escriba, todavía tiene tus datos
}

const GRUPO: Record<Falta, Grupo> = {
  reintentar_baja: "falta", otra_direccion: "falta", revisar_respuesta: "falta", denunciar: "falta", pedir_borrado: "falta",
  esperar: "esperando", nada: "listo",
};
const ORDEN: Falta[] = ["revisar_respuesta", "otra_direccion", "denunciar", "reintentar_baja", "pedir_borrado", "esperar", "nada"];

/** Solo las empresas a las que les pediste algo (baja o borrado). */
export function filasSeguimiento(ramas: Nodo[]): FilaSeguimiento[] {
  return ramas
    .filter((r) => r.baja.tipo !== "ninguna" || r.borrado.tipo !== "ninguno")
    .map((r) => {
      const falta = queFalta(r.baja, r.borrado);
      // Si solo pediste la baja y todavía corren las 48 h, esperamos antes de insistir con el borrado.
      const grupo = falta === "pedir_borrado" && r.baja.tipo === "esperando" ? "esperando" : GRUPO[falta];
      return { id: r.id, etiqueta: r.etiqueta, podada: r.podada, baja: r.baja, borrado: r.borrado, falta, grupo };
    })
    .sort((a, b) => ORDEN.indexOf(a.falta) - ORDEN.indexOf(b.falta) || a.etiqueta.localeCompare(b.etiqueta));
}

export interface Resumen {
  bajas: { verificadas: number; esperando: number; volvieron: number };
  borrados: { confirmados: number; enviados: number; respondieron: number; rebotaron: number; vencidos: number; sinPedir: number };
  falta: number;
}

export function resumir(filas: FilaSeguimiento[]): Resumen {
  const cuenta = (f: (x: FilaSeguimiento) => boolean) => filas.filter(f).length;
  return {
    bajas: {
      verificadas: cuenta((x) => x.baja.tipo === "verificada"),
      esperando: cuenta((x) => x.baja.tipo === "esperando"),
      volvieron: cuenta((x) => x.baja.tipo === "sigue_escribiendo" || x.baja.tipo === "resuscripcion"),
    },
    borrados: {
      confirmados: cuenta((x) => x.borrado.tipo === "confirmado"),
      enviados: cuenta((x) => x.borrado.tipo === "enviado"),
      respondieron: cuenta((x) => x.borrado.tipo === "respondio"),
      rebotaron: cuenta((x) => x.borrado.tipo === "rebotado"),
      vencidos: cuenta((x) => x.borrado.tipo === "vencido" || x.borrado.tipo === "rechazado"),
      sinPedir: cuenta((x) => x.borrado.tipo === "ninguno"),
    },
    falta: cuenta((x) => x.grupo === "falta"),
  };
}

/** Lo que cambió entre dos escaneos: para contarlo al terminar. */
export interface Cambio {
  id: string;
  etiqueta: string;
  tipo: "verificada" | "volvio" | "respondio" | "rebote" | "vencio" | "confirmado";
}

export const TEXTO_CAMBIO: Record<Cambio["tipo"], string> = {
  verificada: "baja verificada: dejó de escribirte",
  volvio: "volvió a escribirte",
  respondio: "respondió tu carta",
  rebote: "la carta rebotó",
  vencio: "venció el plazo sin respuesta",
  confirmado: "confirmó el borrado",
};

export type Foto = Map<string, { baja: EstadoBaja["tipo"]; borrado: EstadoBorrado["tipo"] }>;

export const fotografiar = (ramas: Nodo[]): Foto => new Map(ramas.map((r) => [r.id, { baja: r.baja.tipo, borrado: r.borrado.tipo }]));

export function cambiosEntre(antes: Foto, ahora: Nodo[]): Cambio[] {
  const cambios: Cambio[] = [];
  for (const r of ahora) {
    const a = antes.get(r.id);
    if (!a) continue;
    const sumar = (tipo: Cambio["tipo"]) => cambios.push({ id: r.id, etiqueta: r.etiqueta, tipo });
    if (a.baja !== r.baja.tipo) {
      if (r.baja.tipo === "verificada") sumar("verificada");
      if (r.baja.tipo === "sigue_escribiendo" || r.baja.tipo === "resuscripcion") sumar("volvio");
    }
    if (a.borrado !== r.borrado.tipo) {
      if (r.borrado.tipo === "respondio") sumar("respondio");
      if (r.borrado.tipo === "rebotado") sumar("rebote");
      if (r.borrado.tipo === "vencido") sumar("vencio");
      if (r.borrado.tipo === "confirmado") sumar("confirmado");
    }
  }
  return cambios;
}
