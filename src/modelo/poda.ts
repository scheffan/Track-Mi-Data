/**
 * Poda: lo que se puede hacer con una lista de empresas.
 *
 * Dos modos bien separados:
 *  - DESUSCRIBIR: cortar los mails. La empresa sigue teniendo tus datos.
 *  - LIMPIEZA DE DATOS: pedir que borren tus datos (carta legal).
 *
 * Este archivo es lógica pura (sin red): decide el método de baja de cada empresa,
 * arma las acciones y verifica en el siguiente escaneo si la baja funcionó.
 */
import type { Catalogo } from "./catalogo";
import type { Accion, DatoExpuesto, Entidad, Jurisdiccion, Plantilla } from "./esquemas";
import type { Remitente } from "../escaneo/clasificador";
import { calcularVencimiento, generarCarta, type CartaGenerada } from "./plantillas";
import { NOMBRE_DATO } from "./datos";

export type ModoPoda = "desuscribir" | "limpieza";

/**
 * - un_clic: baja automática (RFC 8058), la app la hace sola.
 * - enlace: hay que abrir la página de la empresa y confirmar (de a una).
 * - mail: hay que mandar un mail de baja.
 * - ninguno: el remitente no ofrece baja en los encabezados.
 */
export type MetodoBaja = "un_clic" | "enlace" | "mail" | "ninguno";

/** Gmail exige a los grandes remitentes procesar la baja en 48 horas: después de eso se verifica. */
export const DIAS_PARA_VERIFICAR_BAJA = 2;

export interface PlanBaja {
  entidadId: string;
  metodo: MetodoBaja;
  /** URL https o dirección mailto según el método. */
  destino: string | null;
}

export function planBaja(entidadId: string, r: Remitente | undefined): PlanBaja {
  const https = r?.enlacesBaja.find((e) => e.startsWith("https:")) ?? null;
  const mailto = r?.enlacesBaja.find((e) => e.toLowerCase().startsWith("mailto:")) ?? null;
  if (r?.unClic && https) return { entidadId, metodo: "un_clic", destino: https };
  if (https) return { entidadId, metodo: "enlace", destino: https };
  if (mailto) return { entidadId, metodo: "mail", destino: mailto };
  return { entidadId, metodo: "ninguno", destino: null };
}

/** Agrupa el plan por método, para mostrar el resumen antes de ejecutar. */
export function resumirPlan(planes: PlanBaja[]): Record<MetodoBaja, PlanBaja[]> {
  const res: Record<MetodoBaja, PlanBaja[]> = { un_clic: [], enlace: [], mail: [], ninguno: [] };
  for (const p of planes) res[p.metodo].push(p);
  return res;
}

export function accionBajaEnviada(hallazgoId: string, hoy: string): Accion {
  return {
    id: `baja-${hallazgoId}-${hoy}`,
    hallazgo_id: hallazgoId,
    tipo: "baja_newsletter",
    jurisdiccion: null,
    plantilla_id: null,
    estado: "enviado",
    fecha_envio: hoy,
    vence_el: calcularVencimiento(hoy, DIAS_PARA_VERIFICAR_BAJA, "corridos"),
  };
}

export function accionReclamoEnviado(hallazgoId: string, plantilla: Plantilla, hoy: string): Accion {
  return {
    id: `reclamo-${hallazgoId}-${hoy}`,
    hallazgo_id: hallazgoId,
    tipo: "reclamo_supresion",
    jurisdiccion: plantilla.jurisdiccion,
    plantilla_id: plantilla.id,
    estado: "enviado",
    fecha_envio: hoy,
    vence_el: calcularVencimiento(hoy, plantilla.plazo_respuesta_dias, plantilla.tipo_plazo),
  };
}

/**
 * Verificación con el siguiente escaneo:
 * - baja enviada y la empresa te siguió escribiendo después del plazo → vencida (no cumplió);
 * - baja enviada, el plazo pasó y no escribió más → resuelta;
 * - reclamo de borrado sin respuesta después del plazo legal → vencido (toca reclamar a la AAIP).
 */
export function verificarAcciones(
  acciones: Accion[],
  remitenteDe: (hallazgoId: string) => Remitente | undefined,
  fechaEscaneo: string,
  hoy: string,
): Accion[] {
  return acciones.map((a) => {
    if (a.estado !== "enviado" || !a.vence_el) return a;
    if (a.tipo === "baja_newsletter") {
      const ultimo = remitenteDe(a.hallazgo_id)?.ultimo;
      if (ultimo && ultimo > a.vence_el) return { ...a, estado: "vencido", respuesta: `Siguió escribiendo (último mail: ${ultimo})` };
      if (fechaEscaneo > a.vence_el) return { ...a, estado: "resuelto", respuesta: "No volvió a escribir después del plazo" };
      return a;
    }
    if (a.tipo === "reclamo_supresion" && hoy > a.vence_el) {
      return { ...a, estado: "vencido", respuesta: "Venció el plazo legal sin respuesta registrada" };
    }
    return a;
  });
}

/** Qué ley usar para la carta: la de la empresa si es europea, si no la argentina. */
export function jurisdiccionPara(entidad: Entidad): Jurisdiccion {
  const europa = ["AT", "BE", "BG", "HR", "CY", "CZ", "DK", "EE", "FI", "FR", "DE", "GR", "HU", "IE", "IT", "LV", "LT", "LU", "MT", "NL", "PL", "PT", "RO", "SK", "SI", "ES", "SE"];
  if (europa.includes(entidad.pais) && entidad.jurisdicciones.includes("UE_GDPR")) return "UE_GDPR";
  return "AR_25326";
}

/** Arma la carta de pedido de borrado para una empresa. Se completa en el navegador. */
export function cartaParaEntidad(
  catalogo: Catalogo,
  entidad: Entidad,
  datos: DatoExpuesto[],
  persona: { nombre: string; email: string },
  hoy: string,
): { plantilla: Plantilla; carta: CartaGenerada } | null {
  const jur = jurisdiccionPara(entidad);
  const plantilla = catalogo.plantillas.find((p) => p.jurisdiccion === jur && p.tipo_accion === "reclamo_supresion");
  if (!plantilla) return null;
  const [a, m, d] = hoy.split("-");
  const carta = generarCarta(plantilla, {
    empresa: entidad.nombre,
    nombre: persona.nombre,
    email: persona.email,
    datos_expuestos: datos.map((x) => NOMBRE_DATO[x].toLowerCase()).join(", "),
    fecha: `${d}/${m}/${a}`,
  });
  return { plantilla, carta };
}

/** Enlace para abrir un borrador en el programa de correo, con la carta ya escrita. */
export function enlaceBorrador(destinatario: string | null, asunto: string, cuerpo: string): string {
  const para = destinatario && /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(destinatario) ? encodeURIComponent(destinatario) : "";
  return `mailto:${para}?subject=${encodeURIComponent(asunto)}&body=${encodeURIComponent(cuerpo)}`;
}

/** Separa un enlace mailto: en destinatario, asunto y cuerpo. */
export function parsearMailto(mailto: string): { para: string; asunto: string; cuerpo: string } {
  const sinPrefijo = mailto.replace(/^mailto:/i, "");
  const [direccion, consulta = ""] = sinPrefijo.split("?");
  const params = new URLSearchParams(consulta);
  return {
    para: decodeURIComponent(direccion),
    asunto: params.get("subject") ?? "",
    cuerpo: params.get("body") ?? "",
  };
}

/**
 * Abre la ventana de redactar de Gmail con todo completo. Funciona aunque el navegador
 * no tenga un programa de correo asociado a los enlaces mailto:.
 */
export function enlaceGmailRedactar(o: { para?: string | null; asunto: string; cuerpo: string; cuenta?: string }): string {
  const p = new URLSearchParams({ view: "cm", fs: "1", su: o.asunto, body: o.cuerpo });
  if (o.para && /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(o.para)) p.set("to", o.para);
  if (o.cuenta) p.set("authuser", o.cuenta);
  return `https://mail.google.com/mail/?${p}`;
}

/** Abre tu Gmail mostrando solo los mails de ese remitente. */
export function enlaceGmailRemitente(dominio: string, cuenta?: string): string {
  const cuentaParam = cuenta ? `?authuser=${encodeURIComponent(cuenta)}` : "";
  return `https://mail.google.com/mail/${cuentaParam}#search/${encodeURIComponent(`from:${dominio}`)}`;
}
