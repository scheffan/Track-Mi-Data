/**
 * Web Worker que lee el archivo MBOX de a pedazos, en segundo plano, para no trabar la página.
 * No hace ningún pedido de red: solo lee el archivo que elegiste.
 */
import { LectorMbox } from "./mbox";
import { AgrupadorRemitentes, type Remitente } from "./clasificador";

export type MensajeWorker =
  | { tipo: "progreso"; leidos: number; total: number; mensajes: number }
  | { tipo: "fin"; remitentes: Remitente[]; mensajes: number }
  | { tipo: "error"; motivo: string };

const enviar = (m: MensajeWorker) => self.postMessage(m);

self.onmessage = async (e: MessageEvent<{ archivo: File }>) => {
  const { archivo } = e.data;
  try {
    const agrupador = new AgrupadorRemitentes();
    const lector = new LectorMbox((m) => agrupador.agregar(m));
    const decodificador = new TextDecoder("utf-8", { fatal: false });
    const flujo = archivo.stream().getReader();
    let leidos = 0;
    let ultimoAviso = 0;

    for (;;) {
      const { done, value } = await flujo.read();
      if (done) break;
      leidos += value.byteLength;
      lector.agregar(decodificador.decode(value, { stream: true }));
      if (leidos - ultimoAviso > 8 * 1024 * 1024) {
        ultimoAviso = leidos;
        enviar({ tipo: "progreso", leidos, total: archivo.size, mensajes: lector.mensajes });
      }
    }
    lector.agregar(decodificador.decode());
    lector.terminar();
    enviar({ tipo: "fin", remitentes: agrupador.resultado(), mensajes: lector.mensajes });
  } catch (err) {
    enviar({ tipo: "error", motivo: err instanceof Error ? err.message : String(err) });
  }
};
