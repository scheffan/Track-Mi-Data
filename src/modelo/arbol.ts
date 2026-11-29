/**
 * Traduce los datos del usuario a la estructura del árbol que dibuja la escena 3D.
 *
 *   raíces (tus datos: DNI, mail, huella…) ──► vos ──► tronco (internet)
 *        ──► ramas gruesas (una por categoría: Finanzas, Suscripciones, Laboral…)
 *        ──► ramas (empresas que tienen tus datos)
 *              └──► hojas (cada dato tuyo que tiene esa empresa)
 *
 * Cada hoja es una copia de una raíz viviendo en una empresa.
 * La escena 3D solo consume esta salida: si cambia la fuente de datos, el dibujo no se toca.
 */
import type { Catalogo } from "./catalogo";
import type { Accion, Categoria, DatoExpuesto, DatosUsuario, Entidad, Origen, Relacion, TipoAccion } from "./esquemas";
import { EXTRA_PRIORIDAD_CATEGORIA, FAMILIA_DE, NOMBRE_CATEGORIA, NOMBRE_DATO, type Familia } from "./datos";
import { puntaje } from "./prioridad";
import { estadoBaja, estadoBorrado, estaPodada, type EstadoBaja, type EstadoBorrado } from "./poda";

export type NivelNodo = "dato" | "nucleo" | "tronco" | "grupo" | "rama" | "hoja";

/** Estado visual de una rama: el estado del pedido a esa empresa. */
export type EstadoVisual =
  | "sin_accion" // se puede borrar, nadie lo pidió todavía
  | "en_proceso" // pedido enviado o a medio camino
  | "vencido" // venció el plazo sin respuesta (toca reclamar a la AAIP)
  | "rechazado" // la empresa se negó
  | "retenido" // obligación legal de conservar
  | "asegurado" // no se borró, pero se protegió (contraseña, 2FA)
  | "parcial" // se borró una parte de los datos
  | "desuscripto" // dejó de mandarte mails, pero sigue teniendo tus datos
  | "resuelto"; // se borró todo: el follaje cae

export interface Nodo {
  id: string;
  nivel: NivelNodo;
  etiqueta: string;
  entidad_id: string | null;
  dato: DatoExpuesto | null;
  familia: Familia | null;
  categoria: Categoria | null;
  estado: EstadoVisual;
  /** Ramas: si se la diste vos (gruesa) o llegó por terceros (fina). */
  consentida: boolean;
  origenes: Origen[];
  /** Ramas: sus datos. Raíces: en qué ramas está ese dato (sin contar las caídas). */
  datos: DatoExpuesto[];
  ramas: string[];
  hallazgo_ids: string[];
  cae: boolean;
  /** Rama gruesa (categoría) a la que pertenece una rama u hoja. */
  grupo: string | null;
  /** Qué tan urgente es ocuparse de esta empresa (ver prioridad.ts). */
  prioridad: number;
  relaciones: Relacion[];
  /** Te desuscribiste y no volvió a mandarte publicidad: sale del árbol vivo y va al montón de podadas. */
  podada: boolean;
  /** Ramas: dónde está la baja (pedido más reciente). */
  baja: EstadoBaja;
  /** Ramas: dónde está el pedido de borrado. En el árbol seco define el color. */
  borrado: EstadoBorrado;
  /** Ramas: dominio de la empresa (para buscar por "mercadolibre.com.ar" aunque se llame distinto). */
  dominio: string;
}

export interface Arista {
  id: string;
  desde: string;
  hasta: string;
  tipo: "raiz" | "tronco" | "rama" | "flujo" | "hoja";
  /** null = camino directo y consentido (línea sólida). */
  certeza: "confirmado" | "probable" | null;
}

export interface Arbol {
  nodos: Nodo[];
  aristas: Arista[];
}

export const ID_NUCLEO = "vos";
export const ID_INTERNET = "internet";
export const idRaiz = (d: DatoExpuesto) => `dato:${d}`;
export const idHoja = (entidadId: string, d: DatoExpuesto) => `${entidadId}:${d}`;
export const idGrupo = (c: Categoria) => `grupo:${c}`;
/**
 * Árbol seco: las empresas de las que te desuscribiste, con la misma estructura (tronco y ramas gruesas
 * por categoría). Su color dice en qué está el pedido de borrado.
 */
export const ID_TRONCO_SECO = "tronco-seco";
export const idGrupoSeco = (c: Categoria) => `seco:${c}`;

/**
 * Acciones que, resueltas, sacan el dato de esa entidad.
 * Ojo: darse de baja de un newsletter NO está acá: corta los mails, pero la empresa conserva tus datos.
 */
export const ACCIONES_QUE_BORRAN: TipoAccion[] = ["reclamo_supresion", "opt_out_broker", "cierre_cuenta"];

/** Datos que una acción resuelta efectivamente borró. */
export function datosBorrados(acciones: Accion[], datosDelHallazgo: DatoExpuesto[]): Set<DatoExpuesto> {
  const borrados = new Set<DatoExpuesto>();
  for (const a of acciones) {
    if (a.estado !== "resuelto" || !ACCIONES_QUE_BORRAN.includes(a.tipo)) continue;
    for (const d of a.datos ?? datosDelHallazgo) borrados.add(d);
  }
  return borrados;
}

export function estadoVisual(
  entidad: Entidad,
  acciones: Accion[],
  totalDatos: number,
  borrados: number,
): EstadoVisual {
  if (totalDatos > 0 && borrados >= totalDatos) return "resuelto";
  if (acciones.some((a) => a.estado === "vencido")) return "vencido";
  if (acciones.some((a) => a.estado === "rechazado")) return "rechazado";
  if (acciones.some((a) => a.estado === "enviado")) return "en_proceso";

  const resueltas = acciones.filter((a) => a.estado === "resuelto");
  const pendientes = acciones.filter((a) => a.estado === "pendiente");
  if (resueltas.length > 0 && pendientes.length > 0) return "en_proceso";
  if (borrados > 0) return "parcial";
  if (resueltas.some((a) => a.tipo === "baja_newsletter")) return "desuscripto";
  if (resueltas.length > 0) return "asegurado";

  return entidad.retencion_legal.aplica ? "retenido" : "sin_accion";
}

function nodoBase(id: string, nivel: NivelNodo, etiqueta: string): Nodo {
  return {
    id,
    nivel,
    etiqueta,
    entidad_id: null,
    dato: null,
    familia: null,
    categoria: null,
    estado: "sin_accion",
    consentida: false,
    origenes: [],
    datos: [],
    ramas: [],
    hallazgo_ids: [],
    cae: false,
    grupo: null,
    prioridad: 0,
    relaciones: [],
    podada: false,
    baja: { tipo: "ninguna" },
    borrado: { tipo: "ninguno" },
    dominio: "",
  };
}

export function construirArbol(
  catalogo: Catalogo,
  datos: DatosUsuario,
  hoy: string = new Date().toISOString().slice(0, 10),
): Arbol {
  const entidades = new Map(catalogo.entidades.map((e) => [e.id, e]));
  const accionesPorHallazgo = new Map<string, Accion[]>();
  for (const a of datos.acciones) {
    accionesPorHallazgo.set(a.hallazgo_id, [...(accionesPorHallazgo.get(a.hallazgo_id) ?? []), a]);
  }

  const ramas: Nodo[] = [];
  const hojas: Nodo[] = [];
  const raices = new Map<DatoExpuesto, Nodo>();

  const idsEntidad = [...new Set(datos.hallazgos.map((h) => h.entidad_id))];
  for (const entidadId of idsEntidad) {
    const entidad = entidades.get(entidadId);
    if (!entidad) continue; // la integridad se chequea aparte

    const hallazgos = datos.hallazgos.filter((h) => h.entidad_id === entidadId);
    const datosRama = [...new Set(hallazgos.flatMap((h) => h.datos_expuestos))];
    const acciones = hallazgos.flatMap((h) => accionesPorHallazgo.get(h.id) ?? []);
    const borrados = new Set<DatoExpuesto>();
    for (const h of hallazgos) {
      for (const d of datosBorrados(accionesPorHallazgo.get(h.id) ?? [], h.datos_expuestos)) borrados.add(d);
    }
    const baja = estadoBaja(acciones);
    const podada = estaPodada(baja);
    const borrado = estadoBorrado(acciones);
    const estado = estadoVisual(entidad, acciones, datosRama.length, borrados.size);
    const origenes = [...new Set(hallazgos.map((h) => h.origen))];
    const grupo = podada ? idGrupoSeco(entidad.categoria) : idGrupo(entidad.categoria);
    // Salud (datos sensibles) y finanzas pesan más.
    const prioridad = puntaje(hallazgos, hoy) + (EXTRA_PRIORIDAD_CATEGORIA[entidad.categoria] ?? 0);

    ramas.push({
      ...nodoBase(entidadId, "rama", entidad.nombre),
      entidad_id: entidadId,
      categoria: entidad.categoria,
      estado,
      consentida: origenes.includes("consentido"),
      origenes,
      datos: datosRama,
      hallazgo_ids: hallazgos.map((h) => h.id),
      cae: estado === "resuelto",
      grupo,
      prioridad,
      relaciones: [...new Set(hallazgos.flatMap((h) => h.relaciones ?? []))],
      podada,
      baja,
      borrado,
      dominio: entidad.dominio,
    });

    for (const d of datosRama) {
      const cae = borrados.has(d);
      hojas.push({
        ...nodoBase(idHoja(entidadId, d), "hoja", `${NOMBRE_DATO[d]} · ${entidad.nombre}`),
        entidad_id: entidadId,
        dato: d,
        familia: FAMILIA_DE[d],
        categoria: entidad.categoria,
        estado: cae ? "resuelto" : estado,
        consentida: origenes.includes("consentido"),
        cae,
        grupo,
        prioridad,
        podada,
      });

      const raiz = raices.get(d) ?? {
        ...nodoBase(idRaiz(d), "dato", NOMBRE_DATO[d]),
        dato: d,
        familia: FAMILIA_DE[d],
      };
      if (!cae) raiz.ramas.push(entidadId);
      raices.set(d, raiz);
    }
  }

  // Ramas gruesas: una por categoría, con la cantidad de empresas que agrupa.
  const grupos = new Map<string, Nodo>();
  for (const r of ramas) {
    const cat = r.categoria!;
    const g =
      grupos.get(r.grupo!) ??
      { ...nodoBase(r.grupo!, "grupo", NOMBRE_CATEGORIA[cat]), categoria: cat, podada: r.podada };
    g.ramas.push(r.id);
    g.prioridad = Math.max(g.prioridad, r.prioridad);
    grupos.set(r.grupo!, g);
  }
  for (const g of grupos.values()) {
    g.cae = g.ramas.every((id) => ramas.find((r) => r.id === id)!.cae);
  }

  const haySecas = ramas.some((r) => r.podada);
  const nodos: Nodo[] = [
    nodoBase(ID_NUCLEO, "nucleo", "Vos"),
    nodoBase(ID_INTERNET, "tronco", "Internet"),
    ...(haySecas ? [{ ...nodoBase(ID_TRONCO_SECO, "tronco", "Podadas"), podada: true }] : []),
    ...[...raices.values()],
    ...grupos.values(),
    ...ramas,
    ...hojas,
  ];

  const aristas: Arista[] = [];
  const agregar = (desde: string, hasta: string, tipo: Arista["tipo"], certeza: Arista["certeza"]) =>
    aristas.push({ id: `${desde}->${hasta}`, desde, hasta, tipo, certeza });

  for (const r of raices.values()) agregar(r.id, ID_NUCLEO, "raiz", null);
  agregar(ID_NUCLEO, ID_INTERNET, "tronco", null);
  if (haySecas) agregar(ID_NUCLEO, ID_TRONCO_SECO, "tronco", "probable");

  const enArbol = new Set(ramas.map((r) => r.id));
  const conEntrada = new Set<string>();
  for (const f of datos.flujos) {
    if (!enArbol.has(f.entidad_origen_id) || !enArbol.has(f.entidad_destino_id)) continue;
    agregar(f.entidad_origen_id, f.entidad_destino_id, "flujo", f.certeza);
    conEntrada.add(f.entidad_destino_id);
  }
  for (const g of grupos.values()) agregar(g.podada ? ID_TRONCO_SECO : ID_INTERNET, g.id, "tronco", null);
  for (const r of ramas) {
    if (!conEntrada.has(r.id)) agregar(r.grupo!, r.id, "rama", r.consentida ? null : "probable");
  }
  for (const h of hojas) agregar(h.entidad_id!, h.id, "hoja", null);

  return { nodos, aristas };
}

/**
 * Nodos relacionados con la selección, para resaltar su camino y atenuar el resto.
 * - Raíz: las hojas de ese dato y las ramas que lo tienen ("¿quién tiene mi huella?").
 * - Rama: sus hojas y las raíces de donde salieron.
 * - Hoja: su rama y su raíz.
 * Devuelve null cuando no hay nada que resaltar.
 */
export function relacionados(arbol: Arbol, id: string | null): Set<string> | null {
  if (!id) return null;
  const nodo = arbol.nodos.find((n) => n.id === id);
  if (!nodo || nodo.nivel === "nucleo" || nodo.nivel === "tronco") return null;

  const set = new Set<string>([id, ID_NUCLEO, ID_INTERNET]);
  const hojas = arbol.nodos.filter((n) => n.nivel === "hoja");

  if (nodo.nivel === "dato") {
    for (const h of hojas) {
      if (h.dato === nodo.dato) {
        set.add(h.id);
        set.add(h.entidad_id!);
        set.add(h.grupo!);
      }
    }
  } else if (nodo.nivel === "grupo") {
    for (const h of hojas) {
      if (h.grupo === nodo.id) {
        set.add(h.id);
        set.add(h.entidad_id!);
        set.add(idRaiz(h.dato!));
      }
    }
  } else if (nodo.nivel === "rama") {
    set.add(nodo.grupo!);
    for (const h of hojas) {
      if (h.entidad_id === nodo.id) {
        set.add(h.id);
        set.add(idRaiz(h.dato!));
      }
    }
  } else if (nodo.nivel === "hoja") {
    set.add(nodo.entidad_id!);
    set.add(nodo.grupo!);
    set.add(idRaiz(nodo.dato!));
  }
  return set;
}
