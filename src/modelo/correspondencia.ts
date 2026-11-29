/**
 * Correspondencia con las empresas, usando TU Gmail como registro (sin guardar nada en ningún servidor).
 *
 * Cada carta de borrado sale con un código único en el asunto: "[TMD-7K2FQ]". En cada escaneo leemos los
 * ENCABEZADOS de tus Enviados (nunca el contenido) para encontrar las cartas, y de su hilo, las respuestas.
 * Así el historial se reconstruye solo aunque borres el navegador o cambies de computadora.
 *
 * Ninguna app puede verificar que una empresa borró tus datos: lo que hacemos es juntar evidencia
 * (enviaste, cuándo, si respondieron), controlar el plazo legal y armarte la denuncia si no cumplen.
 */
import type { Accion, Entidad } from "./esquemas";
import { corta } from "./poda";

/** Carta encontrada en tus Enviados (solo encabezados). */
export interface CartaEnviada {
  codigo: string;
  para: string;
  fecha: string;
  hilo: string;
  /** Mensajes de otros en el mismo hilo, después de la carta. */
  respuestas: { fecha: string; de: string }[];
}

export const PATRON_CODIGO = /\[(TMD-[A-Z0-9]{5})\]/;

/** Código determinístico: la misma empresa el mismo día da el mismo código (y se puede recuperar). */
export function codigoCarta(entidadId: string, fecha: string): string {
  let h = 0x811c9dc5;
  for (const c of `${entidadId}|${fecha}`) {
    h ^= c.charCodeAt(0);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  const alfabeto = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // sin 0/O ni 1/I para que se lea bien
  let codigo = "";
  for (let i = 0; i < 5; i++) {
    codigo += alfabeto[h % alfabeto.length];
    h = Math.floor(h / alfabeto.length) ^ (i * 2654435761);
    h >>>= 0;
  }
  return `TMD-${codigo}`;
}

export const conCodigo = (asunto: string, codigo: string) => `${asunto} [${codigo}]`;

/** ¿Qué empresa recibió esta carta? Primero por el código (recalculándolo), después por el dominio del destinatario. */
export function entidadDeCarta(carta: CartaEnviada, entidades: Entidad[], dominioDe: (e: Entidad) => string): Entidad | null {
  const porCodigo = entidades.find((e) => codigoCarta(e.id, carta.fecha) === carta.codigo);
  if (porCodigo) return porCodigo;
  const dominio = carta.para.split("@")[1]?.toLowerCase() ?? "";
  return entidades.find((e) => dominio && (dominio === dominioDe(e) || dominio.endsWith(`.${dominioDe(e)}`))) ?? null;
}

/**
 * Anota en cada pedido de borrado lo que se ve en tu Gmail:
 *  - respuesta en el hilo de la carta (con código) → respondió, seguro;
 *  - mail de la empresa con asunto de privacidad después de la carta → posible respuesta.
 */
/** Aviso automático de "no se pudo entregar" (la dirección no existe). */
export const ES_REBOTE = /mailer-daemon|postmaster|mail delivery|no-?reply-?bounce/i;

export function anotarRespuestas(
  acciones: Accion[],
  cartas: CartaEnviada[],
  privacidadDe: (hallazgoId: string) => string | null | undefined,
): Accion[] {
  const porCodigo = new Map(cartas.map((c) => [c.codigo, c]));
  return acciones.map((a) => {
    if (a.tipo === "baja_newsletter" || !a.fecha_envio) return a;
    const carta = a.codigo ? porCodigo.get(a.codigo) : undefined;
    const posteriores = (carta?.respuestas ?? []).filter((r) => r.fecha >= a.fecha_envio!).sort((x, y) => x.fecha.localeCompare(y.fecha));
    const primera = posteriores.find((r) => !ES_REBOTE.test(r.de));
    const rebote = posteriores.find((r) => ES_REBOTE.test(r.de));
    if (!primera && rebote) return { ...a, rebote: rebote.fecha, rebote_a: carta!.para, hilo: carta!.hilo };
    if (primera) return { ...a, respondio: primera.fecha, respuesta_posible: false, hilo: carta!.hilo };
    const posible = privacidadDe(a.hallazgo_id);
    if (posible && posible > a.fecha_envio) return { ...a, respondio: posible, respuesta_posible: true, ...(carta ? { hilo: carta.hilo } : {}) };
    return carta ? { ...a, hilo: carta.hilo } : a;
  });
}

/** ¿Hay una respuesta que todavía no revisaste? */
export const respuestaPendiente = (a: Accion) => !!a.respondio && (!a.revisada || a.respondio > a.revisada);

export type Clasificacion = "confirmo" | "rechazo" | "pide_datos";

/** Leíste la respuesta en Gmail y nos decís qué dijo. */
export function clasificarRespuesta(acciones: Accion[], hallazgoIds: Set<string>, c: Clasificacion, hoy: string): Accion[] {
  return acciones.map((a) => {
    if (!hallazgoIds.has(a.hallazgo_id) || a.tipo === "baja_newsletter" || !a.fecha_envio || a.estado === "resuelto") return a;
    if (c === "confirmo") return { ...a, estado: "resuelto", revisada: hoy, respuesta: `La empresa confirmó el borrado (${corta(hoy)})` };
    if (c === "rechazo") return { ...a, estado: "rechazado", revisada: hoy, respuesta: `La empresa rechazó el pedido (${corta(hoy)})` };
    return { ...a, revisada: hoy, respuesta: `Pidió más datos para verificar tu identidad (${corta(hoy)}): respondele desde Gmail` };
  });
}

/** Enlace a la conversación en Gmail. */
export function enlaceHilo(hilo: string, cuenta?: string): string {
  return `https://mail.google.com/mail/${cuenta ? `?authuser=${encodeURIComponent(cuenta)}` : ""}#all/${hilo}`;
}

/** Dónde se hace la denuncia ante la autoridad (Argentina: AAIP, por Trámites a Distancia). */
export const AAIP = {
  url: "https://www.argentina.gob.ar/aaip/tramites",
  pasos: "Entrá a Trámites a Distancia (TAD) con clave fiscal nivel 2 o superior y buscá el trámite \"Denuncia por incumplimiento Ley de Protección de Datos Personales\". Adjuntá la carta enviada (desde tus Enviados).",
};

/** Texto de la denuncia por falta de respuesta, listo para pegar en el formulario. */
export function textoDenuncia(p: {
  empresa: string;
  dominio: string;
  nombre: string;
  email: string;
  fechaEnvio: string;
  vence: string | null;
  codigo?: string;
  jurisdiccion: string | null;
}): string {
  const f = (x: string) => x.split("-").reverse().join("/");
  if (p.jurisdiccion === "UE_GDPR") {
    return [
      `Complaint for failure to respond to an erasure request (GDPR, Article 17)`,
      ``,
      `Data subject: ${p.nombre || "[your full name]"} (${p.email})`,
      `Controller: ${p.empresa} (${p.dominio})`,
      `On ${f(p.fechaEnvio)} I sent an erasure request by e-mail${p.codigo ? ` (reference ${p.codigo})` : ""}.`,
      `The one-month deadline of Article 12(3) has passed without a response.`,
      `I request that the supervisory authority intervene. A copy of the request is attached.`,
    ].join("\n");
  }
  return [
    `Denuncia por incumplimiento de la Ley 25.326 (falta de respuesta a pedido de supresión)`,
    ``,
    `Titular de los datos: ${p.nombre || "[tu nombre y apellido]"} (${p.email})`,
    `Responsable de la base de datos: ${p.empresa} (${p.dominio})`,
    ``,
    `El ${f(p.fechaEnvio)} envié por correo electrónico un pedido de supresión de mis datos personales en los términos de los artículos 16 de la Ley 25.326${p.codigo ? ` (referencia ${p.codigo} en el asunto)` : ""}.`,
    `${p.vence ? `El plazo de 5 días hábiles venció el ${f(p.vence)}` : "El plazo de 5 días hábiles venció"} sin que recibiera respuesta.`,
    ``,
    `Solicito que la Agencia de Acceso a la Información Pública intime al responsable a cumplir con la supresión y aplique las sanciones que correspondan.`,
    `Adjunto copia del correo enviado.`,
  ].join("\n");
}
