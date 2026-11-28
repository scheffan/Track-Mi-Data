/**
 * Chequeos que Zod no puede hacer solo: que las referencias entre piezas existan
 * y que no haya ids repetidos. Devuelve la lista de problemas (vacía = todo bien).
 */
import type { Catalogo } from "./catalogo";
import type { DatosUsuario } from "./esquemas";

function repetidos(ids: string[]): string[] {
  const vistos = new Set<string>();
  const dup = new Set<string>();
  for (const id of ids) (vistos.has(id) ? dup : vistos).add(id);
  return [...dup];
}

export function verificarIntegridad(catalogo: Catalogo, datos: DatosUsuario): string[] {
  const errores: string[] = [];
  const entidades = new Map(catalogo.entidades.map((e) => [e.id, e]));
  const plantillas = new Map(catalogo.plantillas.map((p) => [p.id, p]));
  const identificadores = new Set(datos.identificadores.map((i) => i.id));
  const hallazgos = new Set(datos.hallazgos.map((h) => h.id));

  const grupos: [string, string[]][] = [
    ["entidad", catalogo.entidades.map((e) => e.id)],
    ["plantilla", catalogo.plantillas.map((p) => p.id)],
    ["identificador", datos.identificadores.map((i) => i.id)],
    ["hallazgo", datos.hallazgos.map((h) => h.id)],
    ["flujo", datos.flujos.map((f) => f.id)],
    ["acción", datos.acciones.map((a) => a.id)],
  ];
  for (const [tipo, ids] of grupos) {
    for (const id of repetidos(ids)) errores.push(`id de ${tipo} repetido: ${id}`);
  }

  for (const h of datos.hallazgos) {
    if (!identificadores.has(h.identificador_id))
      errores.push(`hallazgo ${h.id}: identificador inexistente ${h.identificador_id}`);
    if (!entidades.has(h.entidad_id))
      errores.push(`hallazgo ${h.id}: entidad inexistente ${h.entidad_id}`);
  }

  for (const f of datos.flujos) {
    for (const ref of [f.entidad_origen_id, f.entidad_destino_id]) {
      if (!entidades.has(ref)) errores.push(`flujo ${f.id}: entidad inexistente ${ref}`);
    }
  }

  const hallazgoPorId = new Map(datos.hallazgos.map((h) => [h.id, h]));
  for (const a of datos.acciones) {
    if (!hallazgos.has(a.hallazgo_id))
      errores.push(`acción ${a.id}: hallazgo inexistente ${a.hallazgo_id}`);
    const h = hallazgoPorId.get(a.hallazgo_id);
    for (const d of a.datos ?? []) {
      if (h && !h.datos_expuestos.includes(d))
        errores.push(`acción ${a.id}: pide borrar ${d}, pero el hallazgo no tiene ese dato`);
    }
    if (a.plantilla_id !== null) {
      const p = plantillas.get(a.plantilla_id);
      if (!p) errores.push(`acción ${a.id}: plantilla inexistente ${a.plantilla_id}`);
      else {
        if (p.jurisdiccion !== a.jurisdiccion)
          errores.push(`acción ${a.id}: la plantilla es de ${p.jurisdiccion} y la acción de ${a.jurisdiccion}`);
        if (p.tipo_accion !== a.tipo)
          errores.push(`acción ${a.id}: la plantilla es para ${p.tipo_accion} y la acción es ${a.tipo}`);
      }
    }
  }

  return errores;
}
