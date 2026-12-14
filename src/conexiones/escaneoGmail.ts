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
import { PATRON_CODIGO, type CartaEnviada } from "../modelo/correspondencia";
import { parsearFecha } from "../escaneo/mbox";

/** Cuántos de tus Enviados (los más nuevos) se revisan buscando cartas de borrado con código. */
export const ENVIADOS_A_REVISAR = 300;

/**
 * Busca tus cartas de borrado en Enviados (por el código [TMD-…] del asunto) y mira su hilo para saber
 * si la empresa respondió. Solo encabezados: nunca el contenido. No toca tu pestaña Principal.
 */
export async function buscarCartas(gmail: ClienteGmail, limitar: () => Promise<void>, cancelado: () => boolean): Promise<CartaEnviada[]> {
  const ids = await gmail.listar("SENT", ENVIADOS_A_REVISAR);
  const cartas: CartaEnviada[] = [];
  await enParalelo(
    ids,
    5,
    async (id) => {
      await limitar();
      try {
        const { hilo, campos } = await gmail.encabezadosDe(id, ["Subject", "To", "Date"]);
        const codigo = (campos.get("subject") ?? "").match(PATRON_CODIGO)?.[1];
        const fecha = parsearFecha(campos.get("date"));
        if (!codigo || !fecha) return;
        const para = (campos.get("to") ?? "").match(/[^<\s,]+@[^>\s,]+/)?.[0]?.toLowerCase() ?? "";
        await limitar();
        const mensajes = await gmail.hilo(hilo);
        const respuestas = mensajes
          .filter((m) => !m.etiquetas.includes("SENT"))
          .map((m) => ({ fecha: parsearFecha(m.fecha) ?? "", de: m.de.match(/[^<\s]+@[^>\s]+/)?.[0]?.toLowerCase() ?? m.de }))
          .filter((m) => m.fecha && m.fecha >= fecha);
        cartas.push({ codigo, para, fecha, hilo, respuestas });
      } catch {
        // una que falle no frena el resto
      }
    },
    cancelado,
  );
  return cartas;
}

export interface ProgresoGmail {
  /** "archivo": modo sin Google (leidos/total en bytes). */
  etapa: "permiso" | "listando" | "leyendo" | "cartas" | "cerrando" | "archivo";
  leidos: number;
  total: number;
  empresas: number;
  fallidos: number;
  /** Modo archivo: mails encontrados hasta ahora. */
  mensajes?: number;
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
  /** Cartas de borrado encontradas en tus Enviados. */
  cartas: CartaEnviada[];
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

    let cartas: CartaEnviada[] = [];
    if (!detener()) {
      avisar({ etapa: "cartas", leidos, total: lista.length, empresas: agrupador.resultado().length, fallidos });
      cartas = await buscarCartas(gmail, limitar, detener).catch(() => []);
    }

    return { email: emailAddress, remitentes: agrupador.resultado(), cartas, leidos, total: lista.length, fallidos, interrumpido };
  } finally {
    // Principio de mínimo privilegio: el permiso se revoca apenas termina (o se corta) el escaneo.
    avisar({ etapa: "cerrando" });
    await conexion.revocar(token).catch(() => undefined);
  }
}
