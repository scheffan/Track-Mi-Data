/**
 * Lector de archivos MBOX que procesa el texto de a pedazos (sirve para archivos de varios GB)
 * y extrae SOLO los encabezados que necesitamos de cada mail. El cuerpo de los mails se saltea.
 *
 * Formato MBOX: cada mensaje empieza con una línea "From " y sus encabezados terminan
 * en la primera línea vacía.
 */

export interface EncabezadosMensaje {
  /** Dirección del remitente, en minúsculas. */
  de: string;
  /** Nombre visible del remitente, si lo tiene. */
  nombre: string;
  /** Dominio completo del remitente (ej. mail.mercadolibre.com.ar). */
  dominio: string;
  asunto: string;
  /** Fecha en formato AAAA-MM-DD, o null si no se pudo leer. */
  fecha: string | null;
  /** Enlaces de baja del encabezado List-Unsubscribe (http/https o mailto). */
  enlacesBaja: string[];
  /** true si el mail viene de una lista de distribución (newsletter). */
  esLista: boolean;
  /** true si el remitente ofrece baja de un clic real (RFC 8058: List-Unsubscribe-Post). */
  bajaUnClic: boolean;
  /** Etiquetas de Gmail (X-Gmail-Labels), si el archivo viene de Google Takeout. */
  etiquetas: string[];
  /** Primer destinatario (To), en minúsculas. Sirve para saber a quién fue una carta tuya. */
  para?: string;
  /** Hilo de Gmail (X-GM-THRID, viene en Google Takeout): une una carta con sus respuestas. */
  hilo?: string | null;
}

const ENCABEZADOS_UTILES = new Set([
  "from", "subject", "date", "list-unsubscribe", "list-unsubscribe-post", "list-id", "x-gmail-labels", "to", "x-gm-thrid",
]);
/** Límite de seguridad para no acumular encabezados enormes en memoria. */
const MAX_BLOQUE_ENCABEZADOS = 64 * 1024;
/** Línea separadora de MBOX: "From <remitente> <fecha con hora>". */
const ES_SEPARADOR = /^From \S+ .*\d{1,2}:\d{2}(:\d{2})?/;

export class LectorMbox {
  private resto = "";
  private enEncabezados = false;
  private lineas: string[] = [];
  private tamanioBloque = 0;
  private alguno = false;
  private anteriorVacia = true;
  private readonly alEncontrar: (m: EncabezadosMensaje) => void;
  /** Cantidad de mensajes encontrados (incluidos los que no tienen remitente válido). */
  mensajes = 0;

  constructor(alEncontrar: (m: EncabezadosMensaje) => void) {
    this.alEncontrar = alEncontrar;
  }

  /** Agrega un pedazo de texto. Los pedazos pueden cortar líneas por la mitad. */
  agregar(texto: string): void {
    const datos = this.resto + texto;
    const partes = datos.split("\n");
    this.resto = partes.pop() ?? "";
    for (const linea of partes) this.procesarLinea(linea.endsWith("\r") ? linea.slice(0, -1) : linea);
  }

  /** Avisa que no hay más texto. */
  terminar(): void {
    if (this.resto) this.procesarLinea(this.resto);
    this.resto = "";
    if (this.enEncabezados) this.cerrarEncabezados();
  }

  private procesarLinea(linea: string): void {
    const anteriorVacia = this.anteriorVacia;
    this.anteriorVacia = linea === "";
    // Un mensaje nuevo empieza con "From remitente fecha", después de una línea vacía (o al inicio).
    // Así una frase del cuerpo que empieza con "From " no se confunde con otro mail.
    if (anteriorVacia && ES_SEPARADOR.test(linea)) {
      if (this.enEncabezados) this.cerrarEncabezados();
      this.enEncabezados = true;
      this.lineas = [];
      this.tamanioBloque = 0;
      this.alguno = true;
      return;
    }
    if (!this.enEncabezados) return; // cuerpo del mail: se ignora
    if (linea === "") {
      this.cerrarEncabezados();
      return;
    }
    if (this.tamanioBloque > MAX_BLOQUE_ENCABEZADOS) return;
    this.tamanioBloque += linea.length;
    // Encabezados "doblados": una línea que empieza con espacio continúa la anterior.
    if ((linea.startsWith(" ") || linea.startsWith("\t")) && this.lineas.length > 0) {
      this.lineas[this.lineas.length - 1] += " " + linea.trim();
    } else {
      this.lineas.push(linea);
    }
  }

  private cerrarEncabezados(): void {
    this.enEncabezados = false;
    if (!this.alguno) return;
    this.mensajes++;
    const campos = new Map<string, string>();
    for (const l of this.lineas) {
      const i = l.indexOf(":");
      if (i <= 0) continue;
      const nombre = l.slice(0, i).trim().toLowerCase();
      if (ENCABEZADOS_UTILES.has(nombre) && !campos.has(nombre)) campos.set(nombre, l.slice(i + 1).trim());
    }
    this.lineas = [];
    const m = mensajeDesdeEncabezados(campos);
    if (m) this.alEncontrar(m);
  }
}

/** Arma el mensaje a partir de sus encabezados (nombre en minúsculas → valor). Lo usan el lector MBOX y Gmail. */
export function mensajeDesdeEncabezados(campos: Map<string, string>): EncabezadosMensaje | null {
  const { direccion, nombre } = parsearDireccion(decodificarMime(campos.get("from") ?? ""));
  const arroba = direccion.lastIndexOf("@");
  if (arroba < 1) return null;
  const enlacesBaja = parsearListaBaja(campos.get("list-unsubscribe") ?? "");
  return {
    de: direccion,
    nombre,
    dominio: direccion.slice(arroba + 1),
    asunto: decodificarMime(campos.get("subject") ?? ""),
    fecha: parsearFecha(campos.get("date")),
    enlacesBaja,
    esLista: campos.has("list-id") || campos.has("list-unsubscribe"),
    bajaUnClic: /one-click/i.test(campos.get("list-unsubscribe-post") ?? "") && enlacesBaja.some((e) => e.startsWith("https:")),
    etiquetas: (campos.get("x-gmail-labels") ?? "")
      .split(",")
      .map((e) => decodificarMime(e).trim())
      .filter(Boolean),
    para: parsearDireccion(decodificarMime((campos.get("to") ?? "").split(",")[0])).direccion || undefined,
    hilo: campos.get("x-gm-thrid") ?? null,
  };
}

/** "Nombre <correo@dominio>" o "correo@dominio" → partes. */
export function parsearDireccion(valor: string): { direccion: string; nombre: string } {
  const angulos = valor.match(/<([^>]+)>/);
  if (angulos) {
    return {
      direccion: angulos[1].trim().toLowerCase(),
      nombre: valor.slice(0, angulos.index).replace(/["']/g, "").trim(),
    };
  }
  const suelta = valor.match(/[^\s<>"]+@[^\s<>"]+/);
  return { direccion: (suelta?.[0] ?? "").toLowerCase(), nombre: "" };
}

export function parsearFecha(valor: string | undefined): string | null {
  if (!valor) return null;
  const d = new Date(valor.replace(/\s*\([^)]*\)\s*$/, ""));
  return Number.isNaN(d.getTime()) ? null : d.toISOString().slice(0, 10);
}

export function parsearListaBaja(valor: string): string[] {
  return [...valor.matchAll(/<([^>]+)>/g)]
    .map((m) => m[1].trim())
    .filter((u) => /^(https?:|mailto:)/i.test(u));
}

/**
 * Decodifica encabezados MIME ("=?UTF-8?B?...?=" o "=?ISO-8859-1?Q?...?=")
 * para leer bien asuntos y nombres con acentos.
 */
export function decodificarMime(valor: string): string {
  return valor
    .replace(/(\?=)\s+(=\?)/g, "$1$2") // palabras codificadas seguidas: sin espacio entre ellas
    .replace(/=\?([^?]+)\?([bBqQ])\?([^?]*)\?=/g, (original, charset: string, modo: string, texto: string) => {
      try {
        const bytes =
          modo.toUpperCase() === "B"
            ? Uint8Array.from(atob(texto), (c) => c.charCodeAt(0))
            : bytesDeQ(texto);
        return new TextDecoder(charset.toLowerCase(), { fatal: false }).decode(bytes);
      } catch {
        return original;
      }
    });
}

function bytesDeQ(texto: string): Uint8Array {
  const salida: number[] = [];
  const t = texto.replace(/_/g, " ");
  for (let i = 0; i < t.length; i++) {
    if (t[i] === "=" && /^[0-9A-Fa-f]{2}$/.test(t.slice(i + 1, i + 3))) {
      salida.push(parseInt(t.slice(i + 1, i + 3), 16));
      i += 2;
    } else {
      salida.push(t.charCodeAt(i));
    }
  }
  return Uint8Array.from(salida);
}
