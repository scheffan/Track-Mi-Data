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
import { codigoCarta, conCodigo } from "./correspondencia";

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

export function accionReclamoEnviado(hallazgoId: string, plantilla: Plantilla, hoy: string, codigo?: string): Accion {
  return {
    ...(codigo ? { codigo } : {}),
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
 * Verificación con cada escaneo. No podemos saber si la empresa procesó la baja (no nos contesta):
 * lo deducimos de tus mails. La prueba es el silencio.
 *  - Te llegó un mail de alta/bienvenida después de la baja → te volviste a suscribir.
 *  - Te siguió llegando PUBLICIDAD después del plazo → no cumplió.
 *  - Pasó el plazo y no llegó publicidad → verificado.
 * Los recibos o avisos de seguridad no cuentan: la empresa puede seguir mandándolos legalmente.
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
      const r = remitenteDe(a.hallazgo_id);
      // Árboles escaneados con versiones viejas no tienen "ultimoPublicidad": se usa el último mail.
      const publicidad = r?.ultimoPublicidad !== undefined ? r.ultimoPublicidad : r?.ultimo;
      const alta = r?.ultimaSuscripcion;
      if (alta && a.fecha_envio && alta > a.fecha_envio) {
        return { ...a, estado: "vencido", motivo: "resuscripcion", respuesta: `Te volviste a suscribir (mail de alta del ${corta(alta)})` };
      }
      if (publicidad && publicidad > a.vence_el) {
        return { ...a, estado: "vencido", motivo: "sigue_escribiendo", respuesta: `Siguió mandando publicidad (último: ${corta(publicidad)})` };
      }
      if (fechaEscaneo > a.vence_el) {
        return { ...a, estado: "resuelto", respuesta: `Sin publicidad desde el ${corta(a.fecha_envio!)} (verificado en el escaneo del ${corta(fechaEscaneo)})` };
      }
      return a;
    }
    // Si la empresa respondió, no vence: falta que revises qué dijo.
    // Si respondió o la carta rebotó (nunca le llegó), no vence.
    if (a.tipo === "reclamo_supresion" && hoy > a.vence_el && !a.rebote && !(a.respondio && (!a.revisada || a.respondio > a.revisada))) {
      return { ...a, estado: "vencido", respuesta: "Venció el plazo legal sin respuesta registrada" };
    }
    return a;
  });
}

/** "2026-11-29" → "29/11". */
export function corta(fecha: string): string {
  const [, m, d] = fecha.slice(0, 10).split("-");
  return `${d}/${m}`;
}

const masNueva = (acciones: Accion[]) =>
  [...acciones].sort((a, b) => (b.fecha_envio ?? "").localeCompare(a.fecha_envio ?? "") || b.id.localeCompare(a.id))[0];

/** Dónde está la baja de una empresa. Solo cuenta el pedido más reciente. */
export type EstadoBaja =
  | { tipo: "ninguna" }
  | { tipo: "esperando"; fecha: string; vence: string }
  | { tipo: "verificada"; fecha: string; detalle: string }
  | { tipo: "sigue_escribiendo"; fecha: string; detalle: string }
  | { tipo: "resuscripcion"; fecha: string; detalle: string };

export function estadoBaja(acciones: Accion[]): EstadoBaja {
  const a = masNueva(acciones.filter((x) => x.tipo === "baja_newsletter" && x.fecha_envio));
  if (!a) return { tipo: "ninguna" };
  const fecha = a.fecha_envio!;
  if (a.estado === "resuelto") return { tipo: "verificada", fecha, detalle: a.respuesta ?? "Verificada" };
  if (a.estado === "vencido") {
    return a.motivo === "resuscripcion"
      ? { tipo: "resuscripcion", fecha, detalle: a.respuesta ?? "Te volviste a suscribir" }
      : { tipo: "sigue_escribiendo", fecha, detalle: a.respuesta ?? "Siguió escribiendo" };
  }
  return { tipo: "esperando", fecha, vence: a.vence_el ?? fecha };
}

/** Podada = te desuscribiste y no hay señales de que siga escribiendo: sale del árbol vivo. */
export const estaPodada = (e: EstadoBaja) => e.tipo === "esperando" || e.tipo === "verificada";

/** Dónde está el pedido de borrado (carta legal o equivalente) de una empresa. */
export type EstadoBorrado =
  | { tipo: "ninguno" }
  | { tipo: "enviado"; fecha: string; vence: string | null; nota?: string }
  | { tipo: "respondio"; fecha: string; cuando: string; posible: boolean; hilo?: string }
  | { tipo: "rebotado"; fecha: string; para: string }
  | { tipo: "vencido"; fecha: string }
  | { tipo: "rechazado"; fecha: string }
  | { tipo: "confirmado"; fecha: string };

export function estadoBorrado(acciones: Accion[]): EstadoBorrado {
  const a = masNueva(acciones.filter((x) => x.tipo !== "baja_newsletter" && x.fecha_envio));
  if (!a) return { tipo: "ninguno" };
  const fecha = a.fecha_envio!;
  if (a.estado === "resuelto") return { tipo: "confirmado", fecha };
  if (a.estado === "vencido") return { tipo: "vencido", fecha };
  if (a.estado === "rechazado") return { tipo: "rechazado", fecha };
  if (a.rebote && !a.respondio) return { tipo: "rebotado", fecha, para: a.rebote_a ?? "" };
  if (a.respondio && (!a.revisada || a.respondio > a.revisada)) {
    return { tipo: "respondio", fecha, cuando: a.respondio, posible: !!a.respuesta_posible, ...(a.hilo ? { hilo: a.hilo } : {}) };
  }
  return { tipo: "enviado", fecha, vence: a.vence_el, ...(a.revisada && a.respuesta ? { nota: a.respuesta } : {}) };
}

/** La empresa respondió que borró tus datos: el pedido de borrado pasa a resuelto. */
export function confirmarBorrado(acciones: Accion[], hallazgoIds: Set<string>, hoy: string): Accion[] {
  return acciones.map((a) =>
    hallazgoIds.has(a.hallazgo_id) && a.tipo !== "baja_newsletter" && a.estado !== "resuelto" && a.fecha_envio
      ? { ...a, estado: "resuelto", respuesta: `La empresa confirmó el borrado (${corta(hoy)})` }
      : a,
  );
}

/** Qué le vas a tener que hacer vos, según el método. Se muestra ANTES de tocar el botón. */
export const QUE_PASA: Record<MetodoBaja, { corto: string; largo: string }> = {
  un_clic: { corto: "⚡ Automática", largo: "Se hace sola: no tenés que hacer nada." },
  enlace: { corto: "↗ Te abre su página", largo: "Te abre la página de baja de la empresa y confirmás ahí." },
  mail: { corto: "✉ Borrador en Gmail", largo: "Te abre un mail de baja listo en Gmail y lo enviás vos." },
  ninguno: { corto: "— Sin baja", largo: "No ofrece baja en sus mails: solo podés pedir el borrado." },
};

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
  const generada = generarCarta(plantilla, {
    empresa: entidad.nombre,
    nombre: persona.nombre,
    email: persona.email,
    datos_expuestos: datos.map((x) => NOMBRE_DATO[x].toLowerCase()).join(", "),
    fecha: `${d}/${m}/${a}`,
  });
  // El código en el asunto permite encontrar la carta y sus respuestas en tu Gmail.
  const carta = { ...generada, asunto: conCodigo(generada.asunto, codigoCarta(entidad.id, hoy)) };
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

const NO_RESPONDE = /no-?reply|noreply|no_reply|noresponder|no-responder|donotreply|do-not-reply|mailer|bounce|notificaci|notification|newsletter|news@|marketing|promo/i;
const ES_MAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

export interface Candidato {
  mail: string;
  /**
   * De dónde sale: catálogo propio, base abierta (datenanfragen, verificada o no), una dirección desde
   * la que te escribe, o una suposición (privacidad@…, puede no existir).
   */
  origen: "catalogo" | "base" | "base_sin_verificar" | "remitente" | "habitual";
}

/**
 * A quién mandarle la carta de borrado, de más a menos confiable:
 * 1. el contacto del catálogo, 2. direcciones desde las que te escribe (salvo las "no-reply"),
 * 3. las direcciones habituales de privacidad del dominio (pueden no existir: si rebota, probá otra).
 */
export function candidatosDestinatario(
  contacto: string | null,
  dominio: string,
  direcciones: string[],
  base?: { email: string; verificado: boolean } | null,
  rebotadas: string[] = [],
): Candidato[] {
  const lista: Candidato[] = [];
  const sumar = (mail: string, origen: Candidato["origen"]) => {
    const m = mail.trim().toLowerCase();
    if (ES_MAIL.test(m) && !lista.some((c) => c.mail === m) && !rebotadas.includes(m)) lista.push({ mail: m, origen });
  };
  if (contacto) sumar(contacto, "catalogo");
  if (base?.email) sumar(base.email, base.verificado ? "base" : "base_sin_verificar");
  for (const d of direcciones) if (!NO_RESPONDE.test(d)) sumar(d, "remitente");
  if (dominio) for (const usuario of ["privacidad", "privacy", "datospersonales"]) sumar(`${usuario}@${dominio}`, "habitual");
  return lista;
}

/** El destinatario que se propone de entrada: nunca una suposición (esas las elegís vos). */
export const destinatarioPropuesto = (c: Candidato[]) => c.find((x) => x.origen !== "habitual")?.mail ?? "";

/** Búsqueda web de la política de privacidad de la empresa, para encontrar el mail correcto. */
export const enlacePoliticaPrivacidad = (dominio: string) =>
  `https://www.google.com/search?q=${encodeURIComponent(`política de privacidad datos personales site:${dominio}`)}`;
