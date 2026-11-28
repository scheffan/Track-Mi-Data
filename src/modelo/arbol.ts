/**
 * Traduce los datos del usuario a la estructura del árbol que dibuja la escena 3D.
 *
 *   vos (núcleo) ──► raíces (lo que diste a propósito)
 *                      └──► tronco: "internet" + intermediarios (brokers que redistribuyen)
 *                              └──► hojas (cedido, filtración, publicado)
 *
 * La escena 3D solo consume esta salida: si cambia la fuente de datos, el dibujo no se toca.
 */
import type { Catalogo } from "./catalogo";
import type {
  Accion,
  Categoria,
  DatoExpuesto,
  DatosUsuario,
  Entidad,
  Hallazgo,
  Origen,
  TipoAccion,
} from "./esquemas";

export type NivelNodo = "nucleo" | "raiz" | "tronco" | "hoja";

/** Estado visual de un nodo (define su color en la escena). */
export type EstadoVisual =
  | "sin_accion" // verde: se puede borrar, nadie lo pidió todavía
  | "en_proceso" // amarillo: pedido enviado o a medio camino
  | "vencido" // naranja: venció el plazo sin respuesta (toca reclamar a la AAIP)
  | "rechazado" // violeta: la empresa se negó
  | "retenido" // rojo: obligación legal de conservar
  | "asegurado" // celeste: no se borró, pero se protegió (contraseña, 2FA)
  | "resuelto"; // la hoja cae: el dato se borró o se dio de baja

export interface Nodo {
  id: string;
  entidad_id: string | null;
  etiqueta: string;
  nivel: NivelNodo;
  categoria: Categoria | null;
  estado: EstadoVisual;
  origenes: Origen[];
  datos_expuestos: DatoExpuesto[];
  hallazgo_ids: string[];
  cae: boolean;
}

export interface Arista {
  id: string;
  desde: string;
  hasta: string;
  tipo: "raiz" | "tronco" | "flujo";
  certeza: "confirmado" | "probable" | null;
}

export interface Arbol {
  nodos: Nodo[];
  aristas: Arista[];
}

export const ID_NUCLEO = "vos";
export const ID_INTERNET = "internet";

/** Acciones que, resueltas, sacan el dato de esa entidad. */
const ACCIONES_QUE_BORRAN: TipoAccion[] = [
  "reclamo_supresion",
  "opt_out_broker",
  "cierre_cuenta",
  "baja_newsletter",
];

export function estadoVisual(entidad: Entidad, acciones: Accion[]): EstadoVisual {
  const borrada = acciones.some(
    (a) => a.estado === "resuelto" && ACCIONES_QUE_BORRAN.includes(a.tipo),
  );
  if (borrada) return "resuelto";
  if (acciones.some((a) => a.estado === "vencido")) return "vencido";
  if (acciones.some((a) => a.estado === "rechazado")) return "rechazado";
  if (acciones.some((a) => a.estado === "enviado")) return "en_proceso";

  const resueltas = acciones.filter((a) => a.estado === "resuelto");
  const pendientes = acciones.filter((a) => a.estado === "pendiente");
  if (resueltas.length > 0 && pendientes.length > 0) return "en_proceso";
  if (resueltas.length > 0) return "asegurado";

  return entidad.retencion_legal.aplica ? "retenido" : "sin_accion";
}

export function construirArbol(catalogo: Catalogo, datos: DatosUsuario): Arbol {
  const entidades = new Map(catalogo.entidades.map((e) => [e.id, e]));

  const hallazgosPorEntidad = new Map<string, Hallazgo[]>();
  for (const h of datos.hallazgos) {
    const lista = hallazgosPorEntidad.get(h.entidad_id) ?? [];
    lista.push(h);
    hallazgosPorEntidad.set(h.entidad_id, lista);
  }

  const accionesPorHallazgo = new Map<string, Accion[]>();
  for (const a of datos.acciones) {
    const lista = accionesPorHallazgo.get(a.hallazgo_id) ?? [];
    lista.push(a);
    accionesPorHallazgo.set(a.hallazgo_id, lista);
  }

  const conSalida = new Set(datos.flujos.map((f) => f.entidad_origen_id));

  const nodos: Nodo[] = [
    nodoFijo(ID_NUCLEO, "Vos", "nucleo"),
    nodoFijo(ID_INTERNET, "Internet", "tronco"),
  ];

  for (const [entidadId, hallazgos] of hallazgosPorEntidad) {
    const entidad = entidades.get(entidadId);
    if (!entidad) continue; // la integridad se chequea aparte

    const origenes = [...new Set(hallazgos.map((h) => h.origen))];
    const acciones = hallazgos.flatMap((h) => accionesPorHallazgo.get(h.id) ?? []);
    const nivel: NivelNodo = origenes.includes("consentido")
      ? "raiz"
      : conSalida.has(entidadId)
        ? "tronco"
        : "hoja";
    const estado = estadoVisual(entidad, acciones);

    nodos.push({
      id: entidadId,
      entidad_id: entidadId,
      etiqueta: entidad.nombre,
      nivel,
      categoria: entidad.categoria,
      estado,
      origenes,
      datos_expuestos: [...new Set(hallazgos.flatMap((h) => h.datos_expuestos))],
      hallazgo_ids: hallazgos.map((h) => h.id),
      cae: estado === "resuelto",
    });
  }

  const enArbol = new Set(nodos.map((n) => n.id));
  const aristas: Arista[] = [];
  const conEntrada = new Set<string>();

  for (const n of nodos) {
    if (n.nivel === "raiz") {
      aristas.push(arista(ID_NUCLEO, n.id, "raiz", null));
      aristas.push(arista(n.id, ID_INTERNET, "tronco", null));
    }
  }

  for (const f of datos.flujos) {
    if (!enArbol.has(f.entidad_origen_id) || !enArbol.has(f.entidad_destino_id)) continue;
    aristas.push(arista(f.entidad_origen_id, f.entidad_destino_id, "flujo", f.certeza));
    conEntrada.add(f.entidad_destino_id);
  }

  // Lo que no tiene un camino conocido cuelga directamente de "internet".
  for (const n of nodos) {
    if ((n.nivel === "hoja" || (n.nivel === "tronco" && n.id !== ID_INTERNET)) && !conEntrada.has(n.id)) {
      aristas.push(arista(ID_INTERNET, n.id, n.nivel === "hoja" ? "flujo" : "tronco", "probable"));
    }
  }

  return { nodos, aristas };
}

function nodoFijo(id: string, etiqueta: string, nivel: NivelNodo): Nodo {
  return {
    id,
    entidad_id: null,
    etiqueta,
    nivel,
    categoria: null,
    estado: "sin_accion",
    origenes: [],
    datos_expuestos: [],
    hallazgo_ids: [],
    cae: false,
  };
}

function arista(desde: string, hasta: string, tipo: Arista["tipo"], certeza: Arista["certeza"]): Arista {
  return { id: `${desde}->${hasta}`, desde, hasta, tipo, certeza };
}
