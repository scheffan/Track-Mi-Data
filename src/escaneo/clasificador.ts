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
import type { DatoExpuesto, Entidad, Hallazgo } from "../modelo/esquemas";
import type { EncabezadosMensaje } from "./mbox";
import { CORREO_PERSONAL, dominioBase, marca, paisDeDominio } from "./dominios";

export type TipoMensaje = "bienvenida" | "compra" | "seguridad" | "newsletter" | "otro";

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
}

const PALABRAS: [TipoMensaje, RegExp][] = [
  ["bienvenida", /bienvenid|welcome|confirm(á|a|e)? tu|confirma tu|verific|activ(á|a) tu cuenta|activate your|tu cuenta (fue|ha sido) cread|account (was )?created|registr(o|aste|ation)|sign(ed)? up/i],
  ["compra", /pedido|compra|order|receipt|recibo|factura|invoice|env(í|i)o|shipping|pago (aprobado|recibido)|payment (received|confirmation)|tu ticket/i],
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
    };
    r.mensajes++;
    if (m.fecha) {
      if (!r.primero || m.fecha < r.primero) r.primero = m.fecha;
      if (!r.ultimo || m.fecha > r.ultimo) r.ultimo = m.fecha;
    }
    if (m.nombre && r.nombres.length < 3 && !r.nombres.includes(m.nombre)) r.nombres.push(m.nombre);
    for (const t of clasificarMensaje(m.asunto, m.esLista)) r.tipos[t] = (r.tipos[t] ?? 0) + 1;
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
  const exacta = catalogo.entidades.find((e) => dominioBase(e.dominio) === dominio);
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
  return [...datos];
}

/** Un remitente vale la pena si hay señales de una relación real, no un mail suelto. */
export function esRelevante(r: Remitente): boolean {
  if (r.esSpam) return false;
  const senales = (r.tipos.bienvenida ?? 0) + (r.tipos.compra ?? 0) + (r.tipos.seguridad ?? 0) + (r.tipos.newsletter ?? 0);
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
      categoria: "desconocida",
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

    const relacionFuerte = !!(r.tipos.bienvenida || r.tipos.compra || r.tipos.seguridad);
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
      },
    });
  }
  return propuestas;
}
