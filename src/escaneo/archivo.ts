/**
 * Arma el árbol a partir de un archivo de correo (.mbox), por ejemplo el de Google Takeout.
 * Es el "modo sin Google": no hace falta ningún permiso, el archivo se lee en tu navegador.
 *
 * Además de agrupar remitentes (igual que el escaneo de Gmail), busca:
 *  - tu dirección: la que más aparece como remitente de tus Enviados;
 *  - tus cartas de borrado (código [TMD-…] en el asunto) y, por el hilo de Gmail, si la empresa respondió.
 */
import { AgrupadorRemitentes, type Remitente } from "./clasificador";
import type { EncabezadosMensaje } from "./mbox";
import { PATRON_CODIGO, type CartaEnviada } from "../modelo/correspondencia";

/** Etiqueta de Enviados en Takeout (según el idioma de la cuenta). */
const RE_ENVIADO = /^(sent|enviados?|sent mail|correo enviado)$/i;

export interface ResultadoArchivo {
  /** Tu dirección, si se pudo deducir. */
  email: string | null;
  remitentes: Remitente[];
  cartas: CartaEnviada[];
}

export class LectorArchivoCorreo {
  private agrupador = new AgrupadorRemitentes();
  private propios = new Map<string, number>();
  private cartas: Omit<CartaEnviada, "respuestas">[] = [];
  /** Por hilo: mensajes de otros (fecha y remitente). Solo se guardan si el mensaje trae hilo. */
  private hilos = new Map<string, { fecha: string; de: string }[]>();

  agregar(m: EncabezadosMensaje): void {
    const enviado = m.etiquetas.some((e) => RE_ENVIADO.test(e));
    if (enviado) {
      this.propios.set(m.de, (this.propios.get(m.de) ?? 0) + 1);
      const codigo = m.asunto.match(PATRON_CODIGO)?.[1];
      if (codigo && m.fecha) this.cartas.push({ codigo, para: m.para ?? "", fecha: m.fecha, hilo: m.hilo ?? "" });
      return; // tus propios mails no son empresas
    }
    this.agrupador.agregar(m);
    if (m.hilo && m.fecha) {
      const lista = this.hilos.get(m.hilo) ?? [];
      lista.push({ fecha: m.fecha, de: m.de });
      this.hilos.set(m.hilo, lista);
    }
  }

  /** Lo encontrado hasta ahora (sirve para que el árbol crezca mientras se lee). */
  remitentes(): Remitente[] {
    return this.agrupador.resultado();
  }

  resultado(): ResultadoArchivo {
    const email = [...this.propios].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
    const cartas = this.cartas.map((c) => ({
      ...c,
      respuestas: c.hilo ? (this.hilos.get(c.hilo) ?? []).filter((r) => r.fecha >= c.fecha && r.de !== email) : [],
    }));
    return { email, remitentes: this.agrupador.resultado(), cartas };
  }
}
