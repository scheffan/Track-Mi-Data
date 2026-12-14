/**
 * Web Worker que lee el archivo MBOX de a pedazos, en segundo plano, para no trabar la página.
 * No hace ningún pedido de red: solo lee el archivo que elegiste.
 */
import { LectorMbox } from "./mbox";
import type { Remitente } from "./clasificador";
import { LectorArchivoCorreo } from "./archivo";
import type { CartaEnviada } from "../modelo/correspondencia";

export type MensajeWorker =
  | { tipo: "progreso"; leidos: number; total: number; mensajes: number; remitentes?: Remitente[] }
  | { tipo: "fin"; remitentes: Remitente[]; mensajes: number; email: string | null; cartas: CartaEnviada[] }
  | { tipo: "error"; motivo: string };

const enviar = (m: MensajeWorker) => self.postMessage(m);

self.onmessage = async (e: MessageEvent<{ archivo: File }>) => {
  const { archivo } = e.data;
  try {
    const correo = new LectorArchivoCorreo();
    const lector = new LectorMbox((m) => correo.agregar(m));
    const decodificador = new TextDecoder("utf-8", { fatal: false });
    const flujo = archivo.stream().getReader();
    let leidos = 0;
    let ultimoAviso = 0;
    let ultimoArbol = 0;

    for (;;) {
      const { done, value } = await flujo.read();
      if (done) break;
      leidos += value.byteLength;
      lector.agregar(decodificador.decode(value, { stream: true }));
      if (leidos - ultimoAviso > 8 * 1024 * 1024) {
        ultimoAviso = leidos;
        // Cada tanto manda lo encontrado, para que el árbol crezca mientras se lee.
        const conRemitentes = leidos - ultimoArbol > 64 * 1024 * 1024;
        if (conRemitentes) ultimoArbol = leidos;
        enviar({ tipo: "progreso", leidos, total: archivo.size, mensajes: lector.mensajes, remitentes: conRemitentes ? correo.remitentes() : undefined });
      }
    }
    lector.agregar(decodificador.decode());
    lector.terminar();
    const r = correo.resultado();
    enviar({ tipo: "fin", remitentes: r.remitentes, mensajes: lector.mensajes, email: r.email, cartas: r.cartas });
  } catch (err) {
    enviar({ tipo: "error", motivo: err instanceof Error ? err.message : String(err) });
  }
};
