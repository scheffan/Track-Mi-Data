/**
 * Simulación para la demo: marca el borrado de una entidad como resuelto,
 * sin tocar los datos originales (devuelve una copia nueva).
 */
import type { Catalogo } from "./catalogo";
import type { Accion, DatosUsuario, TipoAccion } from "./esquemas";

export type ResultadoSimulacion =
  | { ok: true; datos: DatosUsuario }
  | { ok: false; motivo: string };

const TIPOS_QUE_BORRAN: TipoAccion[] = ["reclamo_supresion", "opt_out_broker", "cierre_cuenta", "baja_newsletter"];

export function simularBorrado(
  catalogo: Catalogo,
  datos: DatosUsuario,
  entidadId: string,
  hoy: string,
): ResultadoSimulacion {
  const entidad = catalogo.entidades.find((e) => e.id === entidadId);
  if (!entidad) return { ok: false, motivo: "Entidad desconocida" };
  if (entidad.retencion_legal.aplica) {
    return { ok: false, motivo: `No se puede borrar: ${entidad.retencion_legal.motivo}` };
  }

  const hallazgos = datos.hallazgos.filter((h) => h.entidad_id === entidadId);
  if (hallazgos.length === 0) return { ok: false, motivo: "No hay datos tuyos en esta entidad" };
  const ids = new Set(hallazgos.map((h) => h.id));

  // Si ya había un pedido de borrado en curso, se marca como resuelto.
  const acciones: Accion[] = datos.acciones.map((a) =>
    ids.has(a.hallazgo_id) && TIPOS_QUE_BORRAN.includes(a.tipo) && a.estado !== "resuelto"
      ? { ...a, estado: "resuelto", fecha_envio: a.fecha_envio ?? hoy, respuesta: "Borrado simulado en la demo" }
      : a,
  );

  // Si no había ninguno, se agrega uno nuevo ya resuelto.
  const tipo: TipoAccion = entidad.categoria === "broker" ? "opt_out_broker" : "cierre_cuenta";
  for (const h of hallazgos) {
    const tienePedido = acciones.some((a) => a.hallazgo_id === h.id && TIPOS_QUE_BORRAN.includes(a.tipo));
    if (!tienePedido) {
      acciones.push({
        id: `sim-${h.id}`,
        hallazgo_id: h.id,
        tipo,
        jurisdiccion: null,
        plantilla_id: null,
        estado: "resuelto",
        fecha_envio: hoy,
        vence_el: null,
        respuesta: "Borrado simulado en la demo",
      });
    }
  }

  return { ok: true, datos: { ...datos, acciones } };
}
