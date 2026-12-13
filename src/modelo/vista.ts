/**
 * Qué parte del árbol se muestra: ramas gruesas abiertas o cerradas, búsqueda y filtros.
 * Con cientos de empresas, mostrar todo a la vez es ilegible: por defecto las ramas gruesas
 * arrancan cerradas y se abren con un clic, o al buscar/filtrar.
 */
import type { Categoria, Relacion } from "./esquemas";
import { ORDEN_CATEGORIAS } from "./datos";
import type { Familia } from "./datos";
import { nivel } from "./prioridad";
import { ID_INTERNET, ID_TRONCO_SECO, type Arbol, type EstadoVisual, type Nodo } from "./arbol";

export interface Filtros {
  busqueda: string;
  estados: EstadoVisual[];
  relaciones: Relacion[];
  familias: Familia[];
  soloPrioridadAlta: boolean;
  /** Solo empresas que únicamente te mandan publicidad (sin cuenta, compras ni procesos laborales). */
  soloPublicidad: boolean;
  /** Podadas (ya no te escriben) que todavía tienen tus datos: falta pedir o confirmar el borrado. */
  podadasConDatos?: boolean;
  /** Solo estas categorías (vacío = todas). */
  categorias?: Categoria[];
  /** Solo empresas con una filtración conocida (Have I Been Pwned). */
  soloFiltradas?: boolean;
}

/** Qué árbol se ve: el vivo, el seco (podadas) o los dos. */
export type QueArbol = "vivo" | "podadas" | "ambos";

export const tieneDatosTodavia = (r: Nodo) => r.podada && r.borrado.tipo !== "confirmado";

export const SIN_FILTROS: Filtros = {
  busqueda: "", estados: [], relaciones: [], familias: [], soloPrioridadAlta: false, soloPublicidad: false,
};

/** ¿Solo te manda publicidad? Son las más seguras para dar de baja en masa. */
export function esSoloPublicidad(rama: Nodo): boolean {
  return rama.relaciones.length > 0 && rama.relaciones.every((r) => r === "suscripcion");
}

/** Hasta esta cantidad de empresas, todas las ramas gruesas arrancan abiertas. */
export const LIMITE_ABIERTO_POR_DEFECTO = 35;

export function hayFiltros(f: Filtros): boolean {
  return (
    f.busqueda.trim() !== "" || f.estados.length > 0 || f.relaciones.length > 0 || f.familias.length > 0 ||
    f.soloPrioridadAlta || f.soloPublicidad || !!f.podadasConDatos || !!f.categorias?.length || !!f.soloFiltradas
  );
}

const normalizar = (t: string) => t.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

/** ¿La empresa (rama) cumple los filtros? */
export function coincide(rama: Nodo, hojas: Nodo[], f: Filtros, filtrada: (rama: Nodo) => boolean = () => false): boolean {
  const q = normalizar(f.busqueda.trim());
  if (q && !normalizar(rama.etiqueta).includes(q) && !normalizar(rama.dominio).includes(q)) return false;
  if (f.estados.length && !f.estados.includes(rama.estado)) return false;
  if (f.relaciones.length && !f.relaciones.some((r) => rama.relaciones.includes(r))) return false;
  if (f.familias.length && !hojas.some((h) => !h.cae && f.familias.includes(h.familia!))) return false;
  if (f.soloPrioridadAlta && nivel(rama.prioridad) !== "alta") return false;
  if (f.soloPublicidad && !esSoloPublicidad(rama)) return false;
  if (f.podadasConDatos && !tieneDatosTodavia(rama)) return false;
  if (f.categorias?.length && !f.categorias.includes(rama.categoria!)) return false;
  if (f.soloFiltradas && !filtrada(rama)) return false;
  return true;
}

export interface Vista {
  /** El árbol con solo lo visible. */
  arbol: Arbol;
  /** Empresas que cumplen los filtros, de mayor a menor prioridad. */
  coincidencias: Nodo[];
  /** Ramas gruesas abiertas en esta vista. */
  abiertos: Set<string>;
  /** Cuántas empresas que cumplen los filtros hay en cada rama gruesa. */
  conteo: Map<string, number>;
}

/**
 * @param abiertos ramas gruesas que el usuario abrió; null = automático
 *                 (todas abiertas si hay pocas empresas, cerradas si hay muchas).
 */
export function calcularVista(
  arbol: Arbol,
  abiertos: Set<string> | null,
  f: Filtros,
  que: QueArbol = "ambos",
  filtrada?: (rama: Nodo) => boolean,
): Vista {
  const hojasDe = new Map<string, Nodo[]>();
  for (const n of arbol.nodos) {
    if (n.nivel === "hoja") hojasDe.set(n.entidad_id!, [...(hojasDe.get(n.entidad_id!) ?? []), n]);
  }
  // Al buscar por nombre se busca en los dos árboles (vivo y seco), aunque se esté viendo uno solo.
  const deEsteArbol = (n: Nodo) => que === "ambos" || !!f.busqueda.trim() || (que === "podadas") === n.podada;
  const ramas = arbol.nodos.filter((n) => n.nivel === "rama");
  const coincidencias = ramas.filter((r) => deEsteArbol(r) && coincide(r, hojasDe.get(r.id) ?? [], f, filtrada)).sort((a, b) => b.prioridad - a.prioridad);

  const conteo = new Map<string, number>();
  for (const r of coincidencias) conteo.set(r.grupo!, (conteo.get(r.grupo!) ?? 0) + 1);

  const filtrando = hayFiltros(f);
  const abiertosEfectivos = new Set<string>(
    abiertos ?? (ramas.length <= LIMITE_ABIERTO_POR_DEFECTO ? [...conteo.keys()] : []),
  );
  // Al filtrar, las ramas gruesas con resultados se abren solas (las podadas, solo si se busca por nombre).
  if (filtrando) for (const g of conteo.keys()) abiertosEfectivos.add(g);

  const ramasVisibles = new Set(coincidencias.filter((r) => abiertosEfectivos.has(r.grupo!)).map((r) => r.id));
  const visible = (n: Nodo): boolean => {
    switch (n.nivel) {
      case "nucleo":
      case "dato":
        return true;
      case "tronco":
        if (n.id === ID_TRONCO_SECO) return que !== "vivo" && [...conteo.keys()].some((g) => g.startsWith("seco:"));
        return n.id !== ID_INTERNET || que !== "podadas";
      case "grupo":
        return conteo.has(n.id);
      case "rama":
        return ramasVisibles.has(n.id);
      case "hoja":
        return ramasVisibles.has(n.entidad_id!) && (!f.familias.length || f.familias.includes(n.familia!));
    }
  };

  const nodos = arbol.nodos.filter(visible);
  const ids = new Set(nodos.map((n) => n.id));
  return {
    arbol: { nodos, aristas: arbol.aristas.filter((a) => ids.has(a.desde) && ids.has(a.hasta)) },
    coincidencias,
    abiertos: new Set([...abiertosEfectivos].filter((g) => conteo.has(g))),
    conteo,
  };
}

const ordenGrupo = (id: string) => ORDEN_CATEGORIAS.indexOf(id.replace(/^(seco|grupo):/, "") as Categoria);

/**
 * Nodos "hermanos" del elegido, en el mismo orden en que se dibujan:
 * empresas de la misma rama gruesa (por prioridad), hojas de la misma empresa, ramas gruesas o raíces.
 * Sirve para recorrer el árbol con las flechas ← →.
 */
export function hermanos(arbol: Arbol, id: string): Nodo[] {
  const nodo = arbol.nodos.find((n) => n.id === id);
  if (!nodo) return [];
  const delNivel = arbol.nodos.filter((n) => n.nivel === nodo.nivel);
  switch (nodo.nivel) {
    case "rama":
      return delNivel.filter((n) => n.grupo === nodo.grupo).sort((a, b) => b.prioridad - a.prioridad || a.id.localeCompare(b.id));
    case "hoja":
      return delNivel.filter((n) => n.entidad_id === nodo.entidad_id).sort((a, b) => a.id.localeCompare(b.id));
    case "grupo":
      return delNivel.filter((n) => n.podada === nodo.podada).sort((a, b) => ordenGrupo(a.id) - ordenGrupo(b.id));
    default:
      return delNivel;
  }
}

/** El siguiente (+1) o anterior (−1) en una lista, dando la vuelta al llegar al final. */
export function vecino<T extends { id: string }>(lista: T[], id: string | null, paso: 1 | -1): T | null {
  if (lista.length === 0) return null;
  const i = id ? lista.findIndex((n) => n.id === id) : -1;
  if (i === -1) return paso === 1 ? lista[0] : lista[lista.length - 1];
  return lista[(i + paso + lista.length) % lista.length];
}
