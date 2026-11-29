/**
 * Lee los encabezados de Gmail directamente desde el navegador con la API oficial.
 *
 * - Permiso gmail.metadata: solo encabezados y etiquetas (nunca el cuerpo).
 * - Con ese permiso Gmail no deja usar el buscador, así que se filtra por etiquetas:
 *   las pestañas Notificaciones, Promociones y Social, donde están los mails de empresas.
 *   La pestaña Principal (tus conversaciones personales) no se lee.
 * - Respeta los límites de velocidad de Google y reintenta con espera si lo frenan.
 */
import { mensajeDesdeEncabezados, type EncabezadosMensaje } from "../escaneo/mbox";

const API = "https://gmail.googleapis.com/gmail/v1/users/me";
const ENCABEZADOS = ["From", "Subject", "Date", "List-Unsubscribe", "List-Unsubscribe-Post", "List-Id"];

export const CATEGORIAS_GMAIL = ["CATEGORY_UPDATES", "CATEGORY_PROMOTIONS", "CATEGORY_SOCIAL"] as const;

type Pedir = typeof fetch;
const esperar = (ms: number) => new Promise((r) => setTimeout(r, ms));

export class ErrorGmail extends Error {
  readonly estado: number;
  /** Motivo que da Google (ej. rateLimitExceeded, insufficientPermissions). */
  readonly razon: string;
  constructor(estado: number, mensaje: string, razon = "") {
    super(mensaje);
    this.estado = estado;
    this.razon = razon;
  }
}

/** Motivos de Google que significan "andá más despacio" (se reintenta). */
const RAZONES_DE_VELOCIDAD = /rateLimitExceeded|userRateLimitExceeded|quotaExceeded|backendError|concurrent/i;

/** Saca el motivo y el mensaje del error que devuelve Google. */
export function leerErrorGoogle(cuerpo: string): { razon: string; mensaje: string } {
  try {
    const e = JSON.parse(cuerpo)?.error;
    return { razon: e?.errors?.[0]?.reason ?? e?.status ?? "", mensaje: e?.message ?? "" };
  } catch {
    return { razon: "", mensaje: cuerpo.slice(0, 200) };
  }
}

export class ClienteGmail {
  private readonly token: string;
  private readonly pedir: Pedir;

  constructor(token: string, pedir: Pedir = fetch.bind(globalThis)) {
    this.token = token;
    this.pedir = pedir;
  }

  /** GET con reintentos: si Google frena por velocidad (429/403 de cuota) o falla (5xx), espera y reintenta. */
  async get<T>(ruta: string, intentos = 7): Promise<T> {
    for (let i = 0; ; i++) {
      const r = await this.pedir(`${API}${ruta}`, { headers: { Authorization: `Bearer ${this.token}` } });
      if (r.ok) return (await r.json()) as T;
      const { razon, mensaje } = leerErrorGoogle(await r.text());
      const porVelocidad = r.status === 429 || (r.status === 403 && RAZONES_DE_VELOCIDAD.test(razon + " " + mensaje));
      if ((porVelocidad || r.status >= 500) && i < intentos - 1) {
        await esperar(Math.min(20000, 600 * 2 ** i) + Math.random() * 400);
        continue;
      }
      const detalle = razon ? ` (${razon})` : "";
      if (r.status === 401) throw new ErrorGmail(401, `El permiso de Google venció. Volvé a conectar.${detalle}`, razon);
      if (porVelocidad) throw new ErrorGmail(r.status, `Google pidió ir más despacio y no se pudo seguir${detalle}.`, razon);
      throw new ErrorGmail(r.status, `Gmail respondió ${r.status}${detalle}${mensaje ? `: ${mensaje}` : ""}`, razon);
    }
  }

  async perfil(): Promise<{ emailAddress: string; messagesTotal: number }> {
    return this.get("/profile");
  }

  /** Lista ids de mensajes de una etiqueta, de los más nuevos a los más viejos, hasta `maximo`. */
  async listar(etiqueta: string, maximo: number): Promise<string[]> {
    const ids: string[] = [];
    let pagina: string | undefined;
    do {
      const params = new URLSearchParams({ labelIds: etiqueta, maxResults: String(Math.min(500, maximo - ids.length)) });
      if (pagina) params.set("pageToken", pagina);
      const r = await this.get<{ messages?: { id: string }[]; nextPageToken?: string }>(`/messages?${params}`);
      for (const m of r.messages ?? []) ids.push(m.id);
      pagina = r.nextPageToken;
    } while (pagina && ids.length < maximo);
    return ids;
  }

  /** Encabezados puntuales de un mensaje (para tus Enviados: asunto, destinatario y fecha). */
  async encabezadosDe(id: string, nombres: string[]): Promise<{ hilo: string; campos: Map<string, string> }> {
    const params = new URLSearchParams({ format: "metadata", fields: "threadId,payload/headers" });
    for (const h of nombres) params.append("metadataHeaders", h);
    const r = await this.get<{ threadId: string; payload?: { headers?: { name: string; value: string }[] } }>(`/messages/${id}?${params}`);
    const campos = new Map<string, string>();
    for (const h of r.payload?.headers ?? []) if (!campos.has(h.name.toLowerCase())) campos.set(h.name.toLowerCase(), h.value);
    return { hilo: r.threadId, campos };
  }

  /** Mensajes de un hilo (solo remitente, fecha y etiquetas): para ver si la empresa respondió. */
  async hilo(id: string): Promise<{ de: string; fecha: string; etiquetas: string[] }[]> {
    const params = new URLSearchParams({ format: "metadata", fields: "messages(labelIds,payload/headers)" });
    for (const h of ["From", "Date"]) params.append("metadataHeaders", h);
    const r = await this.get<{ messages?: { labelIds?: string[]; payload?: { headers?: { name: string; value: string }[] } }[] }>(`/threads/${id}?${params}`);
    return (r.messages ?? []).map((m) => {
      const h = new Map((m.payload?.headers ?? []).map((x) => [x.name.toLowerCase(), x.value]));
      return { de: h.get("from") ?? "", fecha: h.get("date") ?? "", etiquetas: m.labelIds ?? [] };
    });
  }

  /** Trae solo los encabezados que necesitamos de un mensaje. */
  async encabezados(id: string): Promise<EncabezadosMensaje | null> {
    const params = new URLSearchParams({ format: "metadata", fields: "id,labelIds,payload/headers" });
    for (const h of ENCABEZADOS) params.append("metadataHeaders", h);
    const r = await this.get<{ labelIds?: string[]; payload?: { headers?: { name: string; value: string }[] } }>(
      `/messages/${id}?${params}`,
    );
    return convertirMensaje(r.payload?.headers ?? [], r.labelIds ?? []);
  }
}

/** Convierte la respuesta de Gmail al mismo formato que usa el lector de archivos. */
export function convertirMensaje(headers: { name: string; value: string }[], etiquetas: string[]): EncabezadosMensaje | null {
  const campos = new Map<string, string>();
  for (const h of headers) {
    const n = h.name.toLowerCase();
    if (!campos.has(n)) campos.set(n, h.value);
  }
  if (etiquetas.includes("SPAM")) campos.set("x-gmail-labels", "Spam");
  return mensajeDesdeEncabezados(campos);
}

/** Ejecuta tareas con un máximo de `simultaneas` a la vez. */
export async function enParalelo<T>(
  items: T[],
  simultaneas: number,
  tarea: (item: T) => Promise<void>,
  cancelado: () => boolean = () => false,
): Promise<void> {
  let siguiente = 0;
  const trabajador = async () => {
    while (siguiente < items.length && !cancelado()) {
      const item = items[siguiente++];
      await tarea(item);
    }
  };
  await Promise.all(Array.from({ length: Math.min(simultaneas, items.length) }, trabajador));
}
