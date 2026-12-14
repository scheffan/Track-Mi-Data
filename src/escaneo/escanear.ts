/**
 * Punto de entrada para escanear un archivo de correo desde la interfaz.
 * El worker va incrustado en el bundle (?worker&inline), así la demo funciona como un solo archivo.
 */
import EscaneoWorker from "./escaneo.worker.ts?worker&inline";
import type { MensajeWorker } from "./escaneo.worker";
import type { Remitente } from "./clasificador";
import type { CartaEnviada } from "../modelo/correspondencia";

export interface ResultadoEscaneo {
  remitentes: Remitente[];
  mensajes: number;
  /** Tu dirección, deducida de tus Enviados (null si el archivo no los trae). */
  email: string | null;
  cartas: CartaEnviada[];
}

export interface ProgresoArchivo {
  leidos: number;
  total: number;
  mensajes: number;
  /** Lo encontrado hasta ahora, cada tanto. */
  remitentes?: Remitente[];
}

export function escanearArchivo(
  archivo: File,
  alProgresar: (p: ProgresoArchivo) => void,
  cancelado: () => boolean = () => false,
): Promise<ResultadoEscaneo> {
  return new Promise((resolver, rechazar) => {
    const worker = new EscaneoWorker();
    worker.onmessage = (e: MessageEvent<MensajeWorker>) => {
      const m = e.data;
      if (m.tipo === "progreso") {
        if (cancelado()) {
          worker.terminate();
          rechazar(new Error("Lectura detenida."));
          return;
        }
        alProgresar({ leidos: m.leidos, total: m.total, mensajes: m.mensajes, remitentes: m.remitentes });
      }
      if (m.tipo === "fin") {
        worker.terminate();
        resolver({ remitentes: m.remitentes, mensajes: m.mensajes, email: m.email, cartas: m.cartas });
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
