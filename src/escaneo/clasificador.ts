/**
 * Convierte los encabezados del correo en hallazgos para el árbol:
 * 1. agrupa los mails por empresa (dominio base del remitente),
 * 2. deduce qué tipo de relación hay (cuenta, compras, newsletter, seguridad),
 * 3. empareja cada empresa con el catálogo (o crea una entidad "sin clasificar"),
 * 4. propone qué datos tuyos probablemente tiene.
 *
 * Todo esto corre en el navegador. Nada se manda a ningún lado.
 */
import type { Catalogo } from "../modelo/catalogo";
import type { Categoria, DatoExpuesto, Entidad, Hallazgo, Relacion } from "../modelo/esquemas";
import type { EncabezadosMensaje } from "./mbox";
import { CORREO_PERSONAL, dominioBase, marca, paisDeDominio } from "./dominios";
import { categoriaPorNombre, categoriaPorPistas, PISTAS_ASUNTO } from "./categorias";

export type TipoMensaje = "bienvenida" | "compra" | "seguridad" | "newsletter" | "laboral" | "otro";

/** Plataformas de búsqueda de empleo y sistemas de selección: lo que mandan es laboral. */
const DOMINIOS_LABORALES = [
  "greenhouse.io", "lever.co", "myworkday.com", "myworkdayjobs.com", "smartrecruiters.com", "bumeran.com.ar",
  "computrabajo.com", "zonajobs.com.ar", "hiringroom.com", "teamtailor.com", "workable.com", "recruitee.com",
  "jobvite.com", "icims.com", "successfactors.com", "taleo.net", "getonbrd.com", "indeed.com",
];

/** Lo que se sabe de cada remitente. Es lo único que sale del lector (sin asuntos completos). */
export interface Remitente {
  dominio: string; // dominio base
  nombres: string[]; // nombres visibles, hasta 3
  mensajes: number;
  primero: string | null;
  ultimo: string | null;
  tipos: Partial<Record<TipoMensaje, number>>;
  enlacesBaja: string[]; // hasta 3
  esSpam: boolean;
  /** Ofrece baja de un clic real (RFC 8058). Puede faltar en árboles escaneados con versiones viejas. */
  unClic?: boolean;
  /** Direcciones desde las que escribe (hasta 3). Para saber "qué es" esta empresa. */
  direcciones?: string[];
  /** Asuntos de sus últimos mails (hasta 3, del más nuevo al más viejo). Quedan solo en tu navegador. */
  asuntos?: { fecha: string | null; asunto: string }[];
  /** Último mail de PUBLICIDAD (no cuenta recibos, avisos de seguridad ni procesos laborales). Verifica las bajas. */
  ultimoPublicidad?: string | null;
  /** Último mail de alta o bienvenida a una suscripción: señal de que te volviste a suscribir. */
  ultimaSuscripcion?: string | null;
  /** Último mail con asunto de privacidad/datos personales: posible respuesta a una carta de borrado. */
  ultimaPrivacidad?: string | null;
  /** Pistas de categoría contadas en los asuntos ("tu turno" → salud, "resumen de tarjeta" → finanzas). */
  pistas?: Partial<Record<Categoria, number>>;
}

const RE_PRIVACIDAD = /privacidad|privacy|datos personales|personal data|supresi(ó|o)n|eliminaci(ó|o)n de (tus|sus) datos|data (deletion|erasure|request)|derechos arco|habeas data|gdpr|dsar/i;

const RE_SUSCRIPCION = /suscri|subscri|newsletter|bienvenid|welcome/i;

const MAX_ASUNTOS = 3;

const PALABRAS: [TipoMensaje, RegExp][] = [
  ["bienvenida", /bienvenid|welcome|confirm(á|a|e)? tu|confirma tu|verific|activ(á|a) tu cuenta|activate your|tu cuenta (fue|ha sido) cread|account (was )?created|registr(o|aste|ation)|sign(ed)? up/i],
  ["compra", /pedido|compra|order|receipt|recibo|factura|invoice|env(í|i)o|shipping|pago (aprobado|recibido)|payment (received|confirmation)|tu ticket/i],
  ["laboral", /postulaci(ó|o)n|postulaste|entrevista|proceso de selecci(ó|o)n|b(ú|u)squeda laboral|candidat|vacante|empleo|oferta laboral|curr(í|i)cul|\bcv\b|recruit|talent|interview|job application|your application|applied for|career/i],
  ["seguridad", /contrase(ñ|n)a|password|inicio de sesi(ó|o)n|nuevo acceso|sign-?in|log ?in|c(ó|o)digo de (verificaci(ó|o)n|seguridad)|security (code|alert)|2fa|autenticaci(ó|o)n/i],
];

export function clasificarMensaje(asunto: string, esLista: boolean): TipoMensaje[] {
  const tipos = PALABRAS.filter(([, re]) => re.test(asunto)).map(([t]) => t);
  if (esLista) tipos.push("newsletter");
  return tipos.length > 0 ? tipos : ["otro"];
}

/** Agrupa los mensajes por empresa. Se usa dentro del lector, mensaje a mensaje. */
export class AgrupadorRemitentes {
  private mapa = new Map<string, Remitente>();

  agregar(m: EncabezadosMensaje): void {
    const base = dominioBase(m.dominio);
    if (!base || CORREO_PERSONAL.has(base)) return;
    const r = this.mapa.get(base) ?? {
      dominio: base,
      nombres: [],
      mensajes: 0,
      primero: null,
      ultimo: null,
      tipos: {},
      enlacesBaja: [],
      esSpam: false,
      unClic: false,
      direcciones: [],
      asuntos: [],
      ultimoPublicidad: null,
      ultimaSuscripcion: null,
    };
    r.mensajes++;
    r.direcciones ??= [];
    r.asuntos ??= [];
    if (r.direcciones.length < 3 && !r.direcciones.includes(m.de)) r.direcciones.push(m.de);
    if (m.asunto.trim()) {
      r.asuntos.push({ fecha: m.fecha, asunto: m.asunto.trim().slice(0, 140) });
      r.asuntos.sort((a, b) => (b.fecha ?? "").localeCompare(a.fecha ?? ""));
      r.asuntos.length = Math.min(r.asuntos.length, MAX_ASUNTOS);
    }
    if (m.fecha) {
      if (!r.primero || m.fecha < r.primero) r.primero = m.fecha;
      if (!r.ultimo || m.fecha > r.ultimo) r.ultimo = m.fecha;
    }
    if (m.nombre && r.nombres.length < 3 && !r.nombres.includes(m.nombre)) r.nombres.push(m.nombre);
    const tipos = clasificarMensaje(m.asunto, m.esLista);
    const remitenteLaboral = /careers|jobs|talent|recruit|seleccion|rrhh|hiring/i.test(`${m.de.split("@")[0]} ${m.nombre}`);
    if ((DOMINIOS_LABORALES.includes(base) || remitenteLaboral) && !tipos.includes("laboral")) tipos.push("laboral");
    for (const t of tipos) r.tipos[t] = (r.tipos[t] ?? 0) + 1;
    r.pistas ??= {};
    for (const [cat, re] of PISTAS_ASUNTO) if (re.test(m.asunto)) r.pistas[cat] = (r.pistas[cat] ?? 0) + 1;
    if (m.fecha) {
      const esPublicidad = tipos.includes("newsletter") && !tipos.some((t) => t === "compra" || t === "seguridad" || t === "laboral");
      if (esPublicidad && (!r.ultimoPublicidad || m.fecha > r.ultimoPublicidad)) r.ultimoPublicidad = m.fecha;
      const esAlta = tipos.includes("bienvenida") && RE_SUSCRIPCION.test(m.asunto);
      if (esAlta && (!r.ultimaSuscripcion || m.fecha > r.ultimaSuscripcion)) r.ultimaSuscripcion = m.fecha;
      if (RE_PRIVACIDAD.test(m.asunto) && (!r.ultimaPrivacidad || m.fecha > r.ultimaPrivacidad)) r.ultimaPrivacidad = m.fecha;
    }
    // Si un mail ofrece baja de un clic, sus enlaces van primero (son los más nuevos y confiables).
    if (m.bajaUnClic && !r.unClic) {
      r.unClic = true;
      r.enlacesBaja = [...m.enlacesBaja, ...r.enlacesBaja.filter((e) => !m.enlacesBaja.includes(e))].slice(0, 3);
    }
    for (const e of m.enlacesBaja) if (r.enlacesBaja.length < 3 && !r.enlacesBaja.includes(e)) r.enlacesBaja.push(e);
    if (m.etiquetas.some((e) => /^(spam|correo no deseado)$/i.test(e))) r.esSpam = true;
    this.mapa.set(base, r);
  }

  resultado(): Remitente[] {
    return [...this.mapa.values()].sort((a, b) => b.mensajes - a.mensajes);
  }
}

export interface Emparejamiento {
  entidad: Entidad;
  confianza: "alta" | "media";
}

/** Busca la empresa en el catálogo: primero por dominio exacto, después por marca. */
export function emparejar(dominio: string, catalogo: Catalogo): Emparejamiento | null {
  const exacta = catalogo.entidades.find(
    (e) => dominioBase(e.dominio) === dominio || (e.otros_dominios ?? []).some((d) => dominioBase(d) === dominio),
  );
  if (exacta) return { entidad: exacta, confianza: "alta" };
  const porMarca = catalogo.entidades.find((e) => marca(dominioBase(e.dominio)) === marca(dominio));
  return porMarca ? { entidad: porMarca, confianza: "media" } : null;
}

/** Qué datos tuyos probablemente tiene, según los tipos de mail que te manda. */
export function datosProbables(r: Remitente): DatoExpuesto[] {
  const datos = new Set<DatoExpuesto>(["email"]);
  if (r.tipos.bienvenida || r.tipos.seguridad) {
    datos.add("nombre");
    datos.add("password");
  }
  if (r.tipos.compra) {
    datos.add("historial_compras");
    datos.add("direccion");
  }
  if (r.tipos.laboral) {
    datos.add("nombre");
    datos.add("telefono");
    datos.add("cv");
  }
  return [...datos];
}

/** Tipos de relación con la empresa, a partir de los tipos de mail. */
export function relacionesDe(r: Remitente): Relacion[] {
  const rel: Relacion[] = [];
  if (r.tipos.bienvenida) rel.push("cuenta");
  if (r.tipos.compra) rel.push("compras");
  if (r.tipos.newsletter) rel.push("suscripcion");
  if (r.tipos.seguridad) rel.push("seguridad");
  if (r.tipos.laboral) rel.push("laboral");
  return rel;
}

/** Categoría para una empresa que no está en el catálogo, según lo que más te manda. */
export function categoriaDeducida(r: Remitente): Categoria {
  if (r.tipos.laboral) return "laboral";
  const porNombre = categoriaPorNombre(r.dominio, r.nombres);
  if (porNombre) return porNombre;
  // Árboles escaneados antes de las pistas: se usan los últimos asuntos guardados.
  const pistas = r.pistas ?? Object.fromEntries(PISTAS_ASUNTO.map(([c, re]) => [c, (r.asuntos ?? []).filter((a) => re.test(a.asunto)).length * 2]));
  const porAsuntos = categoriaPorPistas(pistas);
  if (porAsuntos) return porAsuntos;
  const relacionFuerte = r.tipos.bienvenida || r.tipos.compra || r.tipos.seguridad;
  if (!relacionFuerte && r.tipos.newsletter) return "suscripcion";
  return "desconocida";
}

/** Un remitente vale la pena si hay señales de una relación real, no un mail suelto. */
export function esRelevante(r: Remitente): boolean {
  if (r.esSpam) return false;
  const senales =
    (r.tipos.bienvenida ?? 0) + (r.tipos.compra ?? 0) + (r.tipos.seguridad ?? 0) + (r.tipos.newsletter ?? 0) + (r.tipos.laboral ?? 0);
  return senales > 0 || r.mensajes >= 3;
}

export const idDeDominio = (dominio: string) => dominio.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

export interface Propuesta {
  remitente: Remitente;
  entidad: Entidad;
  /** true si la entidad no estaba en el catálogo y se creó a partir del correo. */
  nueva: boolean;
  hallazgo: Hallazgo;
}

/** Arma la propuesta de hallazgos que el usuario revisa antes de que entren al árbol. */
export function proponerHallazgos(
  remitentes: Remitente[],
  catalogo: Catalogo,
  identificadorId: string,
  hoy: string,
): Propuesta[] {
  const propuestas: Propuesta[] = [];
  const usadas = new Set<string>();

  for (const r of remitentes.filter(esRelevante)) {
    const par = emparejar(r.dominio, catalogo);
    const entidad: Entidad = par?.entidad ?? {
      id: idDeDominio(r.dominio),
      nombre: r.nombres[0] || r.dominio,
      categoria: categoriaDeducida(r),
      dominio: r.dominio,
      pais: paisDeDominio(r.dominio),
      contacto_baja: null,
      url_borrado: null,
      dificultad: "desconocida",
      pasos_borrado: [],
      jurisdicciones: ["AR_25326"],
      retencion_legal: { aplica: false },
      fuente: "detectada",
      verificado: false,
    };
    if (usadas.has(entidad.id)) continue; // dos dominios de la misma empresa: queda el de más mails
    usadas.add(entidad.id);

    const relacionFuerte = !!(r.tipos.bienvenida || r.tipos.compra || r.tipos.seguridad || r.tipos.laboral);
    propuestas.push({
      remitente: r,
      entidad,
      nueva: !par,
      hallazgo: {
        id: `h-correo-${idDeDominio(r.dominio)}`,
        identificador_id: identificadorId,
        entidad_id: entidad.id,
        origen: "consentido",
        fuente_deteccion: "correo",
        datos_expuestos: datosProbables(r),
        fecha_deteccion: hoy,
        confianza: par?.confianza === "alta" && relacionFuerte ? "alta" : relacionFuerte || par ? "media" : "baja",
        nota: `${r.mensajes} mails${r.primero ? ` desde ${r.primero}` : ""}`,
        relaciones: relacionesDe(r),
        ...(r.ultimo ? { ultima_actividad: r.ultimo } : {}),
      },
    });
  }
  return propuestas;
}
