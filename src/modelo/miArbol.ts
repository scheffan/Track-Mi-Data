/**
 * "Mi árbol": arma los datos del usuario a partir de lo encontrado en su correo,
 * y lo guarda solo en su navegador.
 */
import type { Catalogo } from "./catalogo";
import type { Accion, DatosUsuario } from "./esquemas";
import { proponerHallazgos, type Remitente } from "../escaneo/clasificador";

export interface MiArbolGuardado {
  version: 1;
  email: string;
  fecha: string;
  remitentes: Remitente[];
  /** Entidades que el usuario marcó como "no es mío". */
  descartadas: string[];
  acciones: Accion[];
}

export const ID_MI_EMAIL = "mi-email";
const CLAVE = "track-mi-data:mi-arbol:v1";

export function armarMiArbol(guardado: MiArbolGuardado, catalogoBase: Catalogo): { catalogo: Catalogo; datos: DatosUsuario } {
  const propuestas = proponerHallazgos(guardado.remitentes, catalogoBase, ID_MI_EMAIL, guardado.fecha).filter(
    (p) => !guardado.descartadas.includes(p.entidad.id),
  );
  const nuevas = propuestas.filter((p) => p.nueva).map((p) => p.entidad);
  const hallazgos = propuestas.map((p) => p.hallazgo);
  const ids = new Set(hallazgos.map((h) => h.id));
  return {
    catalogo: { entidades: [...catalogoBase.entidades, ...nuevas], plantillas: catalogoBase.plantillas },
    datos: {
      version: 1,
      identificadores: [{ id: ID_MI_EMAIL, tipo: "email", valor: guardado.email, verificado: true }],
      hallazgos,
      flujos: [],
      acciones: guardado.acciones.filter((a) => ids.has(a.hallazgo_id)),
    },
  };
}

/** Lee lo guardado. Si el navegador no permite guardar o los datos no son válidos, devuelve null. */
export function cargarMiArbol(): MiArbolGuardado | null {
  try {
    const crudo = localStorage.getItem(CLAVE);
    if (!crudo) return null;
    const g = JSON.parse(crudo) as MiArbolGuardado;
    return g.version === 1 && Array.isArray(g.remitentes) ? g : null;
  } catch {
    return null;
  }
}

export function guardarMiArbol(g: MiArbolGuardado): void {
  try {
    localStorage.setItem(CLAVE, JSON.stringify(g));
  } catch {
    // Sin almacenamiento disponible: el árbol funciona igual mientras la página esté abierta.
  }
}

export function borrarMiArbol(): void {
  try {
    localStorage.removeItem(CLAVE);
  } catch {
    // nada que borrar
  }
}
