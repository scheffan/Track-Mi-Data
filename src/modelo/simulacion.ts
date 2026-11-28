/**
 * Simulación para la demo: marca como resuelto el borrado de una entidad
 * (completo o de algunos datos), sin tocar los datos originales.
 */
import type { Catalogo } from "./catalogo";
import type { Accion, DatoExpuesto, DatosUsuario, TipoAccion } from "./esquemas";
import { ACCIONES_QUE_BORRAN } from "./arbol";

export type ResultadoSimulacion =
  | { ok: true; datos: DatosUsuario }
  | { ok: false; motivo: string };

/**
 * @param soloDatos si se indica, se borran solo esos datos (una hoja); si no, todo el follaje de la rama.
 */
export function simularBorrado(
  catalogo: Catalogo,
  datos: DatosUsuario,
  entidadId: string,
  hoy: string,
  soloDatos?: DatoExpuesto[],
): ResultadoSimulacion {
  const entidad = catalogo.entidades.find((e) => e.id === entidadId);
  if (!entidad) return { ok: false, motivo: "Entidad desconocida" };
  if (entidad.retencion_legal.aplica) {
    return { ok: false, motivo: `No se puede borrar: ${entidad.retencion_legal.motivo}` };
  }

  const hallazgos = datos.hallazgos.filter((h) => h.entidad_id === entidadId);
  if (hallazgos.length === 0) return { ok: false, motivo: "No hay datos tuyos en esta entidad" };
  const ids = new Set(hallazgos.map((h) => h.id));
  const tipo: TipoAccion = entidad.categoria === "broker" ? "opt_out_broker" : "cierre_cuenta";
  const respuesta = "Borrado simulado en la demo";

  // Borrado completo: los pedidos en curso se marcan como resueltos.
  const acciones: Accion[] = soloDatos
    ? [...datos.acciones]
    : datos.acciones.map((a) =>
        ids.has(a.hallazgo_id) && ACCIONES_QUE_BORRAN.includes(a.tipo) && a.estado !== "resuelto"
          ? { ...a, estado: "resuelto", fecha_envio: a.fecha_envio ?? hoy, respuesta }
          : a,
      );

  for (const h of hallazgos) {
    const objetivo = soloDatos ? soloDatos.filter((d) => h.datos_expuestos.includes(d)) : undefined;
    if (soloDatos && objetivo!.length === 0) continue;
    const sufijo = objetivo ? objetivo.join("-").replace(/_/g, "-") : "todo";
    const id = `sim-${h.id}-${sufijo}`;
    if (acciones.some((a) => a.id === id)) continue;
    acciones.push({
      id,
      hallazgo_id: h.id,
      tipo,
      jurisdiccion: null,
      plantilla_id: null,
      ...(objetivo ? { datos: objetivo } : {}),
      estado: "resuelto",
      fecha_envio: hoy,
      vence_el: null,
      respuesta,
    });
  }

  return { ok: true, datos: { ...datos, acciones } };
}
