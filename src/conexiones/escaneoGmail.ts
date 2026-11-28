/**
 * Escaneo completo de Gmail: pide permiso, lee encabezados de las pestañas de empresas,
 * va agrupando por empresa (para que el árbol crezca en vivo) y al final revoca el permiso.
 *
 * Un mail que no se puede leer no frena el escaneo: se cuenta y se sigue.
 * Solo se corta si el permiso vence o si fallan demasiados seguidos.
 */
import { GMAIL_SCOPE, GOOGLE_CLIENT_ID } from "../config";
import { AgrupadorRemitentes, type Remitente } from "../escaneo/clasificador";
import { pedirToken, revocarToken } from "./google";
import { CATEGORIAS_GMAIL, ClienteGmail, enParalelo, ErrorGmail } from "./gmail";

export interface ProgresoGmail {
  etapa: "permiso" | "listando" | "leyendo" | "cerrando";
  leidos: number;
  total: number;
  empresas: number;
  fallidos: number;
}

export interface OpcionesEscaneo {
  /** Cuántos mails, como máximo, leer de cada pestaña (de los más nuevos a los más viejos). */
  porCategoria: number;
  alProgresar: (p: ProgresoGmail) => void;
  /** Se llama cada tanto con lo encontrado hasta el momento, para que el árbol crezca en vivo. */
  alActualizar: (email: string, remitentes: Remitente[]) => void;
  cancelado: () => boolean;
  /** Para tests: reemplaza la conexión real. */
  conexion?: { token: () => Promise<string>; cliente: (token: string) => ClienteGmail; revocar: (t: string) => Promise<void> };
}

export interface ResultadoGmail {
  email: string;
  remitentes: Remitente[];
  leidos: number;
  total: number;
  fallidos: number;
  /** Si el escaneo se cortó antes de terminar, el motivo. Lo leído hasta ahí sirve igual. */
  interrumpido: string | null;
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

const conexionReal = {
  token: () => pedirToken(GOOGLE_CLIENT_ID, GMAIL_SCOPE),
  cliente: (token: string) => new ClienteGmail(token),
  revocar: revocarToken,
};

export async function escanearGmail(o: OpcionesEscaneo): Promise<ResultadoGmail> {
  const conexion = o.conexion ?? conexionReal;
  const avisar = (p: Partial<ProgresoGmail> & Pick<ProgresoGmail, "etapa">) =>
    o.alProgresar({ leidos: 0, total: 0, empresas: 0, fallidos: 0, ...p });

  avisar({ etapa: "permiso" });
  const token = await conexion.token();

  try {
    const gmail = conexion.cliente(token);
    const { emailAddress } = await gmail.perfil();

    avisar({ etapa: "listando" });
    const ids = new Set<string>();
    for (const categoria of CATEGORIAS_GMAIL) {
      if (o.cancelado()) break;
      for (const id of await gmail.listar(categoria, o.porCategoria)) ids.add(id);
    }

    const agrupador = new AgrupadorRemitentes();
    const limitar = crearLimitador(20);
    const lista = [...ids];
    let leidos = 0;
    let fallidos = 0;
    let fallidosSeguidos = 0;
    let interrumpido: string | null = null;
    const detener = () => o.cancelado() || interrumpido !== null;

    const informar = () => {
      const remitentes = agrupador.resultado();
      avisar({ etapa: "leyendo", leidos, total: lista.length, empresas: remitentes.length, fallidos });
      o.alActualizar(emailAddress, remitentes);
    };

    await enParalelo(
      lista,
      5,
      async (id) => {
        await limitar();
        try {
          const m = await gmail.encabezados(id);
          if (m) agrupador.agregar(m);
          fallidosSeguidos = 0;
        } catch (e) {
          fallidos++;
          fallidosSeguidos++;
          const motivo = e instanceof Error ? e.message : String(e);
          // Si el permiso venció o fallan muchos seguidos, no tiene sentido seguir.
          if ((e instanceof ErrorGmail && e.estado === 401) || fallidosSeguidos >= 25) interrumpido = motivo;
        }
        leidos++;
        if (leidos % 40 === 0 || leidos === lista.length) informar();
      },
      detener,
    );
    informar();

    return { email: emailAddress, remitentes: agrupador.resultado(), leidos, total: lista.length, fallidos, interrumpido };
  } finally {
    // Principio de mínimo privilegio: el permiso se revoca apenas termina (o se corta) el escaneo.
    avisar({ etapa: "cerrando" });
    await conexion.revocar(token).catch(() => undefined);
  }
}
