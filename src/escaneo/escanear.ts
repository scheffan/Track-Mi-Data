/**
 * Punto de entrada para escanear un archivo de correo desde la interfaz.
 * El worker va incrustado en el bundle (?worker&inline), así la demo funciona como un solo archivo.
 */
import EscaneoWorker from "./escaneo.worker.ts?worker&inline";
import type { MensajeWorker } from "./escaneo.worker";
import type { Remitente } from "./clasificador";

export interface ResultadoEscaneo {
  remitentes: Remitente[];
  mensajes: number;
}

export function escanearArchivo(
  archivo: File,
  alProgresar: (leidos: number, total: number, mensajes: number) => void,
): Promise<ResultadoEscaneo> {
  return new Promise((resolver, rechazar) => {
    const worker = new EscaneoWorker();
    worker.onmessage = (e: MessageEvent<MensajeWorker>) => {
      const m = e.data;
      if (m.tipo === "progreso") alProgresar(m.leidos, m.total, m.mensajes);
      if (m.tipo === "fin") {
        worker.terminate();
        resolver({ remitentes: m.remitentes, mensajes: m.mensajes });
      }
      if (m.tipo === "error") {
        worker.terminate();
        rechazar(new Error(m.motivo));
      }
    };
    worker.onerror = (e) => {
      worker.terminate();
      rechazar(new Error(e.message));
    };
    worker.postMessage({ archivo });
  });
}
