/**
 * Escaneo completo de Gmail: pide permiso, lee encabezados de las pestañas de empresas,
 * va agrupando por empresa (para que el árbol crezca en vivo) y al final revoca el permiso.
 */
import { GMAIL_SCOPE, GOOGLE_CLIENT_ID } from "../config";
import { AgrupadorRemitentes, type Remitente } from "../escaneo/clasificador";
import { pedirToken, revocarToken } from "./google";
import { CATEGORIAS_GMAIL, ClienteGmail, enParalelo } from "./gmail";

export interface ProgresoGmail {
  etapa: "permiso" | "listando" | "leyendo" | "cerrando";
  leidos: number;
  total: number;
  empresas: number;
}

export interface OpcionesEscaneo {
  /** Cuántos mails, como máximo, leer de cada pestaña (de los más nuevos a los más viejos). */
  porCategoria: number;
  alProgresar: (p: ProgresoGmail) => void;
  /** Se llama cada tanto con lo encontrado hasta el momento, para que el árbol crezca en vivo. */
  alActualizar: (email: string, remitentes: Remitente[]) => void;
  cancelado: () => boolean;
}

export interface ResultadoGmail {
  email: string;
  remitentes: Remitente[];
  leidos: number;
}

/** Limita la cantidad de pedidos por segundo para no superar el ritmo que Google permite. */
export function crearLimitador(porSegundo: number): () => Promise<void> {
  const intervalo = 1000 / porSegundo;
  let proximo = 0;
  return async () => {
    const ahora = Date.now();
    const turno = Math.max(ahora, proximo);
    proximo = turno + intervalo;
    if (turno > ahora) await new Promise((r) => setTimeout(r, turno - ahora));
  };
}

export async function escanearGmail(o: OpcionesEscaneo): Promise<ResultadoGmail> {
  o.alProgresar({ etapa: "permiso", leidos: 0, total: 0, empresas: 0 });
  const token = await pedirToken(GOOGLE_CLIENT_ID, GMAIL_SCOPE);

  try {
    const gmail = new ClienteGmail(token);
    const { emailAddress } = await gmail.perfil();

    o.alProgresar({ etapa: "listando", leidos: 0, total: 0, empresas: 0 });
    const ids = new Set<string>();
    for (const categoria of CATEGORIAS_GMAIL) {
      if (o.cancelado()) break;
      for (const id of await gmail.listar(categoria, o.porCategoria)) ids.add(id);
    }

    const agrupador = new AgrupadorRemitentes();
    const limitar = crearLimitador(25);
    const lista = [...ids];
    let leidos = 0;

    await enParalelo(
      lista,
      6,
      async (id) => {
        await limitar();
        const m = await gmail.encabezados(id);
        if (m) agrupador.agregar(m);
        leidos++;
        if (leidos % 40 === 0 || leidos === lista.length) {
          const remitentes = agrupador.resultado();
          o.alProgresar({ etapa: "leyendo", leidos, total: lista.length, empresas: remitentes.length });
          o.alActualizar(emailAddress, remitentes);
        }
      },
      o.cancelado,
    );

    return { email: emailAddress, remitentes: agrupador.resultado(), leidos };
  } finally {
    // Principio de mínimo privilegio: el permiso se revoca apenas termina (o se corta) el escaneo.
    o.alProgresar({ etapa: "cerrando", leidos: 0, total: 0, empresas: 0 });
    await revocarToken(token).catch(() => undefined);
  }
}
