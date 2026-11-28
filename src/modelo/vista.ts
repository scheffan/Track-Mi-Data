/**
 * Qué parte del árbol se muestra: ramas gruesas abiertas o cerradas, búsqueda y filtros.
 * Con cientos de empresas, mostrar todo a la vez es ilegible: por defecto las ramas gruesas
 * arrancan cerradas y se abren con un clic, o al buscar/filtrar.
 */
import type { Relacion } from "./esquemas";
import type { Familia } from "./datos";
import { nivel } from "./prioridad";
import type { Arbol, EstadoVisual, Nodo } from "./arbol";

export interface Filtros {
  busqueda: string;
  estados: EstadoVisual[];
  relaciones: Relacion[];
  familias: Familia[];
  soloPrioridadAlta: boolean;
}

export const SIN_FILTROS: Filtros = { busqueda: "", estados: [], relaciones: [], familias: [], soloPrioridadAlta: false };

/** Hasta esta cantidad de empresas, todas las ramas gruesas arrancan abiertas. */
export const LIMITE_ABIERTO_POR_DEFECTO = 35;

export function hayFiltros(f: Filtros): boolean {
  return f.busqueda.trim() !== "" || f.estados.length > 0 || f.relaciones.length > 0 || f.familias.length > 0 || f.soloPrioridadAlta;
}

const normalizar = (t: string) => t.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

/** ¿La empresa (rama) cumple los filtros? */
export function coincide(rama: Nodo, hojas: Nodo[], f: Filtros): boolean {
  if (f.busqueda.trim() && !normalizar(rama.etiqueta).includes(normalizar(f.busqueda.trim()))) return false;
  if (f.estados.length && !f.estados.includes(rama.estado)) return false;
  if (f.relaciones.length && !f.relaciones.some((r) => rama.relaciones.includes(r))) return false;
  if (f.familias.length && !hojas.some((h) => !h.cae && f.familias.includes(h.familia!))) return false;
  if (f.soloPrioridadAlta && nivel(rama.prioridad) !== "alta") return false;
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
export function calcularVista(arbol: Arbol, abiertos: Set<string> | null, f: Filtros): Vista {
  const hojasDe = new Map<string, Nodo[]>();
  for (const n of arbol.nodos) {
    if (n.nivel === "hoja") hojasDe.set(n.entidad_id!, [...(hojasDe.get(n.entidad_id!) ?? []), n]);
  }
  const ramas = arbol.nodos.filter((n) => n.nivel === "rama");
  const coincidencias = ramas.filter((r) => coincide(r, hojasDe.get(r.id) ?? [], f)).sort((a, b) => b.prioridad - a.prioridad);

  const conteo = new Map<string, number>();
  for (const r of coincidencias) conteo.set(r.grupo!, (conteo.get(r.grupo!) ?? 0) + 1);

  const filtrando = hayFiltros(f);
  const abiertosEfectivos = new Set<string>(
    abiertos ?? (ramas.length <= LIMITE_ABIERTO_POR_DEFECTO ? [...conteo.keys()] : []),
  );
  // Al filtrar, las ramas gruesas con resultados se abren solas.
  if (filtrando) for (const g of conteo.keys()) abiertosEfectivos.add(g);

  const ramasVisibles = new Set(coincidencias.filter((r) => abiertosEfectivos.has(r.grupo!)).map((r) => r.id));
  const visible = (n: Nodo): boolean => {
    switch (n.nivel) {
      case "nucleo":
      case "tronco":
      case "dato":
        return true;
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
