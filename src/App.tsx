import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { cargarCatalogo, cargarDatasetFicticio } from "./modelo/catalogo";
import { construirArbol, type EstadoVisual } from "./modelo/arbol";
import type { Categoria, DatoExpuesto } from "./modelo/esquemas";
import { NOMBRE_CATEGORIA, NOMBRE_FAMILIA, ORDEN_FAMILIAS } from "./modelo/datos";
import { simularBorrado } from "./modelo/simulacion";
import { armarMiArbol, borrarMiArbol, cargarMiArbol, guardarMiArbol, type MiArbolGuardado } from "./modelo/miArbol";
import { escanearGmail, type ProgresoGmail } from "./conexiones/escaneoGmail";
import { gmailDisponibleAqui } from "./config";
import { Escena } from "./escena/Escena";
import type { PedidoCamara } from "./escena/Camara";
import { BASE_SECO, ESCALA_SECO, type Vec3 } from "./escena/disposicion";
import { COLOR_BORRADO, COLOR_ESTADO, COLOR_FAMILIA, ETIQUETA_BORRADO, ETIQUETA_ESTADO } from "./escena/colores";
import { PanelNodo } from "./interfaz/PanelNodo";
import { Explorador } from "./interfaz/Explorador";
import { calcularVista, hermanos, SIN_FILTROS, tieneDatosTodavia, vecino, type Filtros, type QueArbol } from "./modelo/vista";
import { Poda } from "./interfaz/Poda";
import { accionBajaEnviada, accionReclamoEnviado, candidatosDestinatario, cartaParaEntidad, estadoBorrado, planBaja, type PlanBaja } from "./modelo/poda";
import { armarRespaldo, descargar, informeCsv, leerRespaldo, unirRespaldo } from "./modelo/respaldo";
import { Desplegable } from "./interfaz/Desplegable";
import { buscar, buscarExacto, cargarFuentes, indexarFiltraciones, type Fuentes } from "./modelo/fuentes";
import { aplicarFiltraciones, bajarFiltraciones, leerFiltracionesGuardadas, URL_HIBP, type ListaFiltraciones } from "./modelo/filtraciones";
import { cambiosEntre, filasSeguimiento, fotografiar, resumir, TEXTO_CAMBIO, type Cambio, type Foto } from "./modelo/seguimiento";
import { Seguimiento } from "./interfaz/Seguimiento";
import { ImportarCorreo } from "./interfaz/ImportarCorreo";
import { Bienvenida } from "./interfaz/Bienvenida";
import { bienvenidaVista } from "./modelo/bienvenida";
import { escanearArchivo } from "./escaneo/escanear";
import { clasificarRespuesta, codigoCarta, type Clasificacion } from "./modelo/correspondencia";
import type { Accion, Plantilla } from "./modelo/esquemas";

const catalogoDemo = cargarCatalogo(true);
const catalogoReal = cargarCatalogo(false);
const datosDemo = cargarDatasetFicticio();
const hoy = () => new Date().toISOString().slice(0, 10);

/** Vistas rápidas: a dónde mira la cámara y desde qué distancia. */
const VISTAS: { nombre: string; objetivo: Vec3; distancia: number; altura?: number }[] = [
  { nombre: "Copa", objetivo: [0, 8.5, 0], distancia: 15, altura: 4 },
  { nombre: "Tronco", objetivo: [0, 3, 0], distancia: 13 },
  { nombre: "Raíces", objetivo: [0, -2.5, 0], distancia: 9, altura: 5 },
  { nombre: "Todo", objetivo: [3, 4.5, -3], distancia: 32 },
  { nombre: "Podadas", objetivo: [BASE_SECO[0], 4.5 * ESCALA_SECO, BASE_SECO[2]], distancia: 11, altura: 3 },
];
const PASO_VERTICAL = 1.5;
/** Mails por pestaña de Gmail en un escaneo (de los más nuevos a los más viejos). */
const MAILS_POR_PESTANIA = 1500;

const ESTADOS: EstadoVisual[] = ["sin_accion", "en_proceso", "vencido", "retenido", "parcial", "asegurado", "rechazado"];

interface EstadoEscaneo {
  progreso: ProgresoGmail | null;
  error: string | null;
  /** Resultado final con algún detalle para mostrar (mails que no se pudieron leer o corte). */
  resumen?: string;
}

export default function App() {
  const [miArbol, setMiArbol] = useState<MiArbolGuardado | null>(() => cargarMiArbol());
  const [modo, setModo] = useState<"demo" | "mio">(() => (cargarMiArbol() ? "mio" : "demo"));
  const [datosDemoActuales, setDatosDemo] = useState(datosDemo);
  const [seleccion, setSeleccion] = useState<string | null>(null);
  const [mostrarEtiquetas, setMostrarEtiquetas] = useState(false);
  const [aviso, setAviso] = useState<string | null>(null);
  const [pedidoCamara, setPedidoCamara] = useState<PedidoCamara | null>(null);
  const [escaneo, setEscaneo] = useState<EstadoEscaneo | null>(null);
  const [abiertos, setAbiertos] = useState<Set<string> | null>(null);
  const [filtros, setFiltros] = useState<Filtros>(SIN_FILTROS);
  const [explorador, setExplorador] = useState(false);
  const [bolsa, setBolsa] = useState<string[]>([]);
  const [podaAbierta, setPodaAbierta] = useState(false);
  const [queArbol, setQueArbol] = useState<QueArbol>("ambos");
  const [seguimiento, setSeguimiento] = useState(false);
  /** Foto de los estados antes de escanear, para contar "qué cambió" al terminar. */
  const fotoAntes = useRef<Foto | null>(null);
  const [cambios, setCambios] = useState<Cambio[] | null>(null);
  // Bases abiertas (contactos de privacidad y cómo borrar cuentas): se cargan aparte, sin frenar la primera pantalla.
  const [fuentes, setFuentes] = useState<Fuentes | null>(null);
  useEffect(() => {
    cargarFuentes().then(setFuentes).catch(() => undefined);
  }, []);
  const archivoRespaldo = useRef<HTMLInputElement>(null);
  const [nombre, setNombre] = useState(() => {
    try {
      return localStorage.getItem("track-mi-data:nombre") ?? "";
    } catch {
      return "";
    }
  });
  const cancelar = useRef(false);
  const [importar, setImportar] = useState(false);
  // Primera visita (sin árbol propio): explica la app en tres pasos.
  const [bienvenida, setBienvenida] = useState(() => !bienvenidaVista() && !cargarMiArbol());

  const { catalogo, datos, remitenteDe } = useMemo(() => {
    if (modo === "mio" && miArbol) return armarMiArbol(miArbol, catalogoReal);
    return { catalogo: catalogoDemo, datos: datosDemoActuales, remitenteDe: null };
  }, [modo, miArbol, datosDemoActuales]);

  // Filtraciones conocidas (Have I Been Pwned): solo si tocás el botón. Se cruzan acá, por dominio exacto.
  const [listaFiltraciones, setListaFiltraciones] = useState<ListaFiltraciones | null>(leerFiltracionesGuardadas);
  const [buscandoFiltraciones, setBuscandoFiltraciones] = useState(false);
  const [errorFiltraciones, setErrorFiltraciones] = useState<string | null>(null);
  const indiceFiltraciones = useMemo(() => (listaFiltraciones ? indexarFiltraciones(listaFiltraciones.filas) : null), [listaFiltraciones]);
  const filtracionesDe = useCallback((dominio: string) => (indiceFiltraciones && dominio ? buscarExacto(indiceFiltraciones, dominio) : null), [indiceFiltraciones]);
  const hayFiltraciones = !!indiceFiltraciones;
  const buscarFiltraciones = () => {
    setBuscandoFiltraciones(true);
    setErrorFiltraciones(null);
    bajarFiltraciones(hoy())
      .then(setListaFiltraciones)
      .catch((e: Error) => setErrorFiltraciones(e.message))
      .finally(() => setBuscandoFiltraciones(false));
  };
  const filtrada = useCallback((r: { dominio: string }) => !!filtracionesDe(r.dominio)?.length, [filtracionesDe]);
  const arbol = useMemo(() => aplicarFiltraciones(construirArbol(catalogo, datos), (d) => !!filtracionesDe(d)?.length), [catalogo, datos, filtracionesDe]);
  const vista = useMemo(() => calcularVista(arbol, abiertos, filtros, queArbol, filtrada), [arbol, abiertos, filtros, queArbol, filtrada]);
  const nodo = seleccion ? arbol.nodos.find((n) => n.id === seleccion) ?? null : null;
  const hojas = arbol.nodos.filter((n) => n.nivel === "hoja");
  const caidas = hojas.filter((n) => n.cae).length;
  const todasLasRamas = arbol.nodos.filter((n) => n.nivel === "rama");
  const podadas = todasLasRamas.filter((n) => n.podada).length;
  const conDatos = todasLasRamas.filter(tieneDatosTodavia).length;
  const filtradasCant = hayFiltraciones ? todasLasRamas.filter(filtrada).length : 0;
  const filas = filasSeguimiento(todasLasRamas);
  const faltan = resumir(filas).falta;
  const empresas = todasLasRamas.length;
  const hojasDe = (ramaId: string) => hojas.filter((h) => h.entidad_id === ramaId);

  const bolsaSet = useMemo(() => new Set(bolsa), [bolsa]);

  /** Cambiar de árbol (demo / mío) vuelve a la vista automática y vacía la poda. */
  const cambiarModo = (m: "demo" | "mio") => {
    setModo(m);
    setAbiertos(null);
    setFiltros(SIN_FILTROS);
    setBolsa([]);
    seleccionar(null);
  };

  // ---------- Lista de poda ----------
  const alternarBolsa = (id: string) => {
    setBolsa((b) => (b.includes(id) ? b.filter((x) => x !== id) : [...b, id]));
    setPodaAbierta(true);
  };
  const agregarABolsa = (ids: string[]) => {
    setBolsa((b) => [...b, ...ids.filter((id) => !b.includes(id))]);
    setPodaAbierta(true);
  };
  /** Ctrl+clic: una empresa (o la empresa de una hoja) entra o sale; una rama gruesa suma todas las suyas. */
  const sumarDesdeNodo = (id: string) => {
    const n = arbol.nodos.find((x) => x.id === id);
    if (!n) return;
    if (n.nivel === "rama") alternarBolsa(n.id);
    else if (n.nivel === "hoja") alternarBolsa(n.entidad_id!);
    else if (n.nivel === "grupo") agregarABolsa(vista.coincidencias.filter((r) => r.grupo === n.id).map((r) => r.id));
  };

  const planDe = (entidadId: string): PlanBaja =>
    remitenteDe ? planBaja(entidadId, remitenteDe.get(entidadId)) : { entidadId, metodo: "un_clic", destino: null };

  /** Agrega acciones a la empresa (actualización funcional: la poda las registra de a una, en un bucle). */
  const registrarAcciones = (entidadId: string, crear: (hallazgoId: string) => Accion) => {
    const nuevas = datos.hallazgos.filter((h) => h.entidad_id === entidadId).map((h) => crear(h.id));
    const unir = (previas: Accion[]) => [...previas.filter((a) => !nuevas.some((n) => n.id === a.id)), ...nuevas];
    if (modo === "mio") setMiArbol((m) => (m ? { ...m, acciones: unir(m.acciones) } : m));
    else setDatosDemo((d) => ({ ...d, acciones: unir(d.acciones) }));
  };
  const bajaRegistrada = (entidadId: string) => registrarAcciones(entidadId, (h) => accionBajaEnviada(h, hoy()));
  const reclamoRegistrado = (entidadId: string, plantilla: Plantilla) =>
    registrarAcciones(entidadId, (h) => accionReclamoEnviado(h, plantilla, hoy(), codigoCarta(entidadId, hoy())));

  const cartaDe = (entidadId: string) => {
    const entidad = catalogo.entidades.find((e) => e.id === entidadId);
    if (!entidad) return null;
    const datosEmpresa = [...new Set(datos.hallazgos.filter((h) => h.entidad_id === entidadId).flatMap((h) => h.datos_expuestos))];
    return cartaParaEntidad(catalogo, entidad, datosEmpresa, { nombre, email: datos.identificadores.find((i) => i.tipo === "email")?.valor ?? "" }, hoy());
  };
  const dominioDe = (entidadId: string) =>
    remitenteDe?.get(entidadId)?.dominio ?? catalogo.entidades.find((e) => e.id === entidadId)?.dominio ?? "";
  /** Direcciones a las que ya les rebotó una carta de esta empresa: no se vuelven a proponer. */
  const rebotadasDe = (entidadId: string) => accionesDe(entidadId).map((a) => a.rebote_a ?? "").filter(Boolean);
  const contactoBaseDe = (entidadId: string) => (fuentes ? buscar(fuentes.contactos, dominioDe(entidadId)) : null);
  const candidatosDe = (entidadId: string) =>
    candidatosDestinatario(destinatarioDe(entidadId), dominioDe(entidadId), remitenteDe?.get(entidadId)?.direcciones ?? [], contactoBaseDe(entidadId), rebotadasDe(entidadId));
  const formularioDe = (entidadId: string) => contactoBaseDe(entidadId)?.formulario || undefined;
  const borrarCuentaDe = (entidadId: string) => (fuentes ? buscar(fuentes.cuentas, dominioDe(entidadId)) : null);
  const destinatarioDe = (entidadId: string) => {
    const c = catalogo.entidades.find((e) => e.id === entidadId)?.contacto_baja ?? null;
    return c && /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(c) ? c : null;
  };
  const retencionDe = (id: string) => {
    const r = catalogo.entidades.find((e) => e.id === id)?.retencion_legal;
    return r?.aplica ? (r.motivo ?? "obligación legal") : null;
  };
  const cambiarNombre = (n: string) => {
    setNombre(n);
    try {
      localStorage.setItem("track-mi-data:nombre", n);
    } catch {
      // sin almacenamiento: el nombre dura mientras la página esté abierta
    }
  };

  const alternarGrupo = (grupoId: string) => {
    const nuevos = new Set(vista.abiertos);
    if (nuevos.has(grupoId)) nuevos.delete(grupoId);
    else nuevos.add(grupoId);
    setAbiertos(nuevos);
  };

  useEffect(() => {
    if (miArbol) guardarMiArbol(miArbol);
  }, [miArbol]);

  function seleccionar(id: string | null) {
    setSeleccion(id);
    setAviso(null);
  }

  /** Al elegir algo: una rama gruesa se abre o cierra; una empresa abre su rama gruesa. Con Ctrl, suma a la poda. */
  const elegir = (id: string | null, agregar = false) => {
    if (agregar && id) return sumarDesdeNodo(id);
    seleccionar(id);
    if (!id) return;
    const n = arbol.nodos.find((x) => x.id === id);
    if (!n) return;
    // Si está en el árbol que no se está viendo (vivo/seco), se muestran los dos.
    if (queArbol !== "ambos" && n.podada !== (queArbol === "podadas") && n.nivel !== "nucleo" && n.nivel !== "dato") setQueArbol("ambos");
    if (n.nivel === "grupo") alternarGrupo(id);
    else if ((n.nivel === "rama" || n.nivel === "hoja") && n.grupo && !vista.abiertos.has(n.grupo)) {
      setAbiertos(new Set([...vista.abiertos, n.grupo]));
    }
  };

  const irA = (v: (typeof VISTAS)[number]) =>
    setPedidoCamara({ n: Date.now(), tipo: "ir", objetivo: v.objetivo, distancia: v.distancia, altura: v.altura });
  const mover = (dy: number) => setPedidoCamara({ n: Date.now(), tipo: "mover", dy });

  /**
   * Teclado:
   *  ↑ ↓   con la lista abierta, recorre las empresas (la cámara las va mostrando); si no, sube y baja la cámara
   *  ← →   pasa al nodo vecino (misma rama gruesa, misma empresa…)
   *  W S   sube y baja la cámara
   *  Espacio  suma o quita la empresa elegida de la lista de poda
   *  Esc   cierra la poda o suelta la selección
   */
  const teclado = useRef<(e: KeyboardEvent) => void>(() => undefined);
  const manejarTecla = (e: KeyboardEvent) => {
    const escribiendo = e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement;
    if (escribiendo && e.key !== "Escape") return;
    const n = seleccion ? arbol.nodos.find((x) => x.id === seleccion) : undefined;
    switch (e.key) {
      case "ArrowUp":
      case "ArrowDown": {
        e.preventDefault();
        const paso = e.key === "ArrowDown" ? 1 : -1;
        if (explorador && vista.coincidencias.length) {
          const actual = n?.nivel === "hoja" ? n.entidad_id : seleccion;
          const sig = vecino(vista.coincidencias, actual, paso);
          if (sig) elegir(sig.id);
        } else mover(-paso * PASO_VERTICAL);
        break;
      }
      case "ArrowLeft":
      case "ArrowRight": {
        if (!seleccion) return;
        e.preventDefault();
        const sig = vecino(hermanos(vista.arbol, seleccion), seleccion, e.key === "ArrowRight" ? 1 : -1);
        if (sig && sig.id !== seleccion) seleccionar(sig.id);
        break;
      }
      case "w":
      case "W":
        mover(PASO_VERTICAL);
        break;
      case "s":
      case "S":
        mover(-PASO_VERTICAL);
        break;
      case " ":
        if (n && (n.nivel === "rama" || n.nivel === "hoja")) {
          e.preventDefault();
          alternarBolsa(n.nivel === "rama" ? n.id : n.entidad_id!);
        }
        break;
      case "Escape":
        if (seguimiento) setSeguimiento(false);
        else if (podaAbierta) setPodaAbierta(false);
        else seleccionar(null);
        break;
    }
  };
  useEffect(() => {
    teclado.current = manejarTecla;
  });
  useEffect(() => {
    const alApretar = (e: KeyboardEvent) => teclado.current(e);
    window.addEventListener("keydown", alApretar);
    return () => window.removeEventListener("keydown", alApretar);
  }, []);

  const borrar = (entidadId: string, soloDatos?: DatoExpuesto[]) => {
    const r = simularBorrado(catalogo, datos, entidadId, hoy(), soloDatos);
    if (!r.ok) return setAviso(r.motivo);
    if (modo === "mio" && miArbol) setMiArbol({ ...miArbol, acciones: r.datos.acciones });
    else setDatosDemo(r.datos);
    setAviso(soloDatos ? "Hoja marcada como borrada." : "Todo el follaje marcado como borrado.");
  };

  /** Leíste la respuesta de la empresa y nos contás qué dijo (solo en mi árbol). */
  const clasificar = (entidadId: string, c: Clasificacion) => {
    const ids = new Set(datos.hallazgos.filter((h) => h.entidad_id === entidadId).map((h) => h.id));
    // Se guarda tu decisión junto con lo que vio el escaneo (respondió, hilo), pero sin congelar
    // los estados calculados: esos se recalculan en cada escaneo.
    const anotada = new Map(datos.acciones.map((a) => [a.id, a]));
    setMiArbol((m) => {
      if (!m) return m;
      const recuperadas = datos.acciones
        .filter((a) => ids.has(a.hallazgo_id) && a.tipo !== "baja_newsletter" && !m.acciones.some((x) => x.id === a.id))
        .map((a) => ({ ...a, estado: "enviado" as const }));
      const base = [...m.acciones, ...recuperadas].map((a) => {
        const x = anotada.get(a.id);
        return x && a.tipo !== "baja_newsletter" ? { ...a, respondio: x.respondio, respuesta_posible: x.respuesta_posible, hilo: x.hilo } : a;
      });
      return { ...m, acciones: clasificarRespuesta(base, ids, c, hoy()) };
    });
    setAviso(c === "confirmo" ? "Listo: borrado confirmado. Las hojas caen." : c === "rechazo" ? "Anotado: rechazó el pedido. Podés denunciarlo." : "Anotado: seguimos esperando.");
  };

  const moverCategoria = (entidadId: string, c: Categoria) => {
    setMiArbol((m) => (m ? { ...m, categorias: { ...m.categorias, [entidadId]: c } } : m));
    // La rama gruesa nueva se abre para que la veas en su lugar.
    setAbiertos((a) => new Set([...(a ?? vista.abiertos), `grupo:${c}`, `seco:${c}`]));
    setAviso(`Movida a ${NOMBRE_CATEGORIA[c]}. Queda guardado.`);
  };

  const accionesDe = (entidadId: string) => {
    const hs = new Set(datos.hallazgos.filter((h) => h.entidad_id === entidadId).map((h) => h.id));
    return datos.acciones.filter((a) => hs.has(a.hallazgo_id));
  };

  // ---------- Respaldo ----------
  const exportarRespaldo = () => {
    if (!miArbol) return;
    descargar(`track-mi-data-respaldo-${hoy()}.json`, JSON.stringify(armarRespaldo(miArbol, hoy()), null, 2), "application/json");
  };
  const exportarInforme = () => {
    const filas = todasLasRamas.map((r) => ({ empresa: r.etiqueta, dominio: remitenteDe?.get(r.id)?.dominio ?? "", acciones: accionesDe(r.id) }));
    descargar(`track-mi-data-pedidos-${hoy()}.csv`, informeCsv(filas, miArbol?.email ?? "", hoy()), "text/csv;charset=utf-8");
  };
  const importarRespaldo = async (archivo: File | undefined) => {
    if (!archivo) return;
    const r = leerRespaldo(await archivo.text());
    if (!r.ok) return setEscaneo({ progreso: null, error: r.motivo });
    setMiArbol((m) => unirRespaldo(m, r.arbol));
    setModo("mio");
    setAbiertos(null);
    setEscaneo({ progreso: null, error: null, resumen: `Respaldo importado: ${r.arbol.acciones.length} pedidos de ${r.arbol.email}. No se perdió nada de lo que ya tenías.` });
  };

  const descartar = (entidadId: string) => {
    if (!miArbol) return;
    setMiArbol({ ...miArbol, descartadas: [...miArbol.descartadas, entidadId] });
    seleccionar(null);
  };

  // Cuando termina un escaneo, el árbol se recalcula: ahí se compara con la foto de antes.
  useEffect(() => {
    if (!fotoAntes.current || escaneo?.progreso) return;
    if (escaneo && !escaneo.resumen && !escaneo.error) return;
    setCambios(cambiosEntre(fotoAntes.current, todasLasRamas));
    fotoAntes.current = null;
  }, [arbol, escaneo, todasLasRamas]);

  const conectarGmail = async () => {
    cancelar.current = false;
    fotoAntes.current = fotografiar(todasLasRamas);
    setCambios(null);
    setEscaneo({ progreso: null, error: null });
    seleccionar(null);
    const base: Omit<MiArbolGuardado, "email" | "remitentes"> = {
      version: 1,
      fecha: hoy(),
      descartadas: miArbol?.descartadas ?? [],
      acciones: miArbol?.acciones ?? [],
    };
    try {
      const r = await escanearGmail({
        porCategoria: MAILS_POR_PESTANIA,
        cancelado: () => cancelar.current,
        alProgresar: (p) => setEscaneo({ progreso: p, error: null }),
        alActualizar: (email, remitentes) => {
          setMiArbol({ ...base, email, remitentes });
          setModo("mio");
        },
      });
      // Si este escaneo no encontró cartas (ej. se cortó), se conservan las de antes.
      setMiArbol({ ...base, email: r.email, remitentes: r.remitentes, cartas: r.cartas.length ? r.cartas : (miArbol?.cartas ?? []) });
      setModo("mio");
      setAbiertos(null);
      if (r.interrumpido) {
        setEscaneo({
          progreso: null,
          error: null,
          resumen: `El escaneo se cortó después de leer ${r.leidos.toLocaleString("es-AR")} de ${r.total.toLocaleString("es-AR")} mails. Lo encontrado hasta ahí quedó guardado. Motivo: ${r.interrumpido}`,
        });
      } else if (r.fallidos > 0) {
        setEscaneo({
          progreso: null,
          error: null,
          resumen: `Listo: ${r.leidos.toLocaleString("es-AR")} mails revisados. ${r.fallidos} no se pudieron leer y se saltearon.`,
        });
      } else {
        setEscaneo(null);
      }
    } catch (e) {
      setEscaneo({ progreso: null, error: e instanceof Error ? e.message : String(e) });
    }
  };

  /** Modo sin Google: lee un .mbox (Google Takeout, Thunderbird…) en un worker, sin ningún permiso. */
  const usarArchivo = async (archivo: File) => {
    if (/\.zip$/i.test(archivo.name)) {
      setEscaneo({ progreso: null, error: "Ese es el .zip de Takeout: descomprimilo primero y elegí el archivo .mbox que hay adentro." });
      return;
    }
    setImportar(false);
    cancelar.current = false;
    fotoAntes.current = fotografiar(todasLasRamas);
    setCambios(null);
    seleccionar(null);
    const base: Omit<MiArbolGuardado, "email" | "remitentes"> = {
      version: 1,
      fecha: hoy(),
      descartadas: miArbol?.descartadas ?? [],
      acciones: miArbol?.acciones ?? [],
    };
    const emailPrevio = miArbol?.email ?? "mi correo";
    const progreso = (leidos: number, total: number, mensajes: number, empresas: number) =>
      setEscaneo({ progreso: { etapa: "archivo", leidos, total, mensajes, empresas, fallidos: 0 }, error: null });
    progreso(0, archivo.size, 0, 0);
    try {
      const r = await escanearArchivo(
        archivo,
        (p) => {
          if (p.remitentes) {
            setMiArbol({ ...base, email: emailPrevio, remitentes: p.remitentes });
            setModo("mio");
          }
          progreso(p.leidos, p.total, p.mensajes, p.remitentes?.length ?? 0);
        },
        () => cancelar.current,
      );
      if (!r.mensajes) {
        setEscaneo({ progreso: null, error: "No encontramos mails en ese archivo. ¿Es un .mbox? (El .zip de Takeout hay que descomprimirlo.)" });
        return;
      }
      setMiArbol({ ...base, email: r.email ?? emailPrevio, remitentes: r.remitentes, cartas: r.cartas.length ? r.cartas : (miArbol?.cartas ?? []) });
      setModo("mio");
      setAbiertos(null);
      setEscaneo({
        progreso: null,
        error: null,
        resumen: `Listo: ${r.mensajes.toLocaleString("es-AR")} mails leídos de tu archivo, ${r.remitentes.length} remitentes${r.cartas.length ? ` y ${r.cartas.length} cartas tuyas de borrado` : ""}. Ya podés borrar el archivo de tu computadora.`,
      });
    } catch (e) {
      setEscaneo({ progreso: null, error: e instanceof Error ? e.message : String(e) });
    }
  };

  const borrarMisDatos = () => {
    borrarMiArbol();
    setMiArbol(null);
    cambiarModo("demo");
  };

  const gmailAqui = gmailDisponibleAqui();
  const p = escaneo?.progreso;

  return (
    <div className="app">
      <Escena
        arbol={vista.arbol}
        seleccion={seleccion}
        mostrarEtiquetas={mostrarEtiquetas}
        onSeleccionar={elegir}
        pedidoCamara={pedidoCamara}
        abiertos={vista.abiertos}
        conteo={vista.conteo}
        bolsa={bolsaSet}
      />

      {explorador && (
        <Explorador
          filtros={filtros}
          coincidencias={vista.coincidencias}
          total={empresas}
          hojasDe={hojasDe}
          onFiltros={setFiltros}
          onSeleccionar={elegir}
          onCerrar={() => setExplorador(false)}
          seleccion={nodo?.nivel === "hoja" ? nodo.entidad_id : seleccion}
          bolsa={bolsaSet}
          onAlternarBolsa={alternarBolsa}
          onAgregarABolsa={agregarABolsa}
          cuenta={modo === "mio" ? miArbol?.email ?? "" : ""}
          categoriasPresentes={new Set(todasLasRamas.map((r) => r.categoria ?? ""))}
          filtrada={hayFiltraciones ? filtrada : undefined}
        />
      )}

      <nav className={`navegador ${explorador ? "oculto" : ""}`} aria-label="Moverse por el árbol">
        <button className="nav-flecha" onClick={() => mover(PASO_VERTICAL)} aria-label="Subir">▲</button>
        {VISTAS.map((v) => (
          <button key={v.nombre} className="nav-vista" onClick={() => irA(v)}>{v.nombre}</button>
        ))}
        <button className="nav-flecha" onClick={() => mover(-PASO_VERTICAL)} aria-label="Bajar">▼</button>
        <button className="nav-vista cerrar-ramas" onClick={() => setAbiertos(new Set())} title="Cierra todas las ramas gruesas que abriste">Cerrar ramas</button>
        <p className="ayuda">
          Arrastrar: girar · Rueda: zoom hacia el cursor · Clic derecho o dos dedos: desplazar · ↑ ↓: subir y bajar
        </p>
      </nav>

      <header className="titulo">
        <h1>Track-Mi-Data</h1>
        {modo === "demo" ? (
          <p>Dónde están tus datos y cómo llegaron ahí · <span className="tenue">demo con datos ficticios</span></p>
        ) : (
          <p>
            El árbol de <strong>{miArbol?.email}</strong> · <span className="tenue">guardado solo en este navegador</span>
          </p>
        )}
        <p className="contador">
          {empresas - podadas} en el árbol{podadas ? ` · ${podadas} podadas (${conDatos} todavía con tus datos)` : ""} · {caidas} de {hojas.length} copias de tus datos borradas
        </p>
      </header>

      <div className="controles">
        <button className={`boton chico ${explorador ? "activo" : ""}`} onClick={() => setExplorador((v) => !v)}>
          Lista y filtros{vista.coincidencias.length !== empresas ? ` (${vista.coincidencias.length})` : ""}
        </button>

        {filas.length > 0 && (
          <button className={`boton chico ${seguimiento ? "activo" : ""} ${faltan ? "con-aviso" : ""}`} onClick={() => setSeguimiento((v) => !v)} title="Qué pediste y en qué quedó">
            Seguimiento{faltan ? ` · ${faltan} por hacer` : ""}
          </button>
        )}

        <Desplegable etiqueta={hayFiltraciones && filtradasCant ? `⚠ Hackeos · ${filtradasCant}` : "⚠ Hackeos"}>
          {(cerrar) => (
            <div className="menu-filtraciones">
              <p className="tenue">
                {listaFiltraciones
                  ? `Lista de Have I Been Pwned del ${listaFiltraciones.bajada.split("-").reverse().join("/")}: a ${filtradasCant} de tus empresas las hackearon alguna vez y se publicaron datos de sus usuarios.`
                  : "¿A cuáles de tus empresas las hackearon y se publicaron datos de sus usuarios? Lo cruzamos con la lista pública de Have I Been Pwned. Ellos ven tu IP, pero no tu mail ni tus empresas: el cruce se hace en tu navegador."}
              </p>
              <button className="boton chico" onClick={buscarFiltraciones} disabled={buscandoFiltraciones}>
                {buscandoFiltraciones ? "Buscando…" : listaFiltraciones ? "Actualizar la lista" : "Buscar empresas hackeadas"}
              </button>
              {errorFiltraciones && <p className="error">{errorFiltraciones}</p>}
              {hayFiltraciones && filtradasCant > 0 && (
                <button
                  className="boton chico"
                  onClick={() => {
                    setFiltros({ ...SIN_FILTROS, soloFiltradas: true });
                    setExplorador(true);
                    cerrar();
                  }}
                >
                  Ver las {filtradasCant} empresas
                </button>
              )}
              <a className="link" href={URL_HIBP} target="_blank" rel="noreferrer">¿Está tu mail? Revisalo vos en haveibeenpwned.com ↗</a>
            </div>
          )}
        </Desplegable>

        <Desplegable etiqueta="Ver">
          {(cerrar) => (
            <>
              <button className="boton chico" onClick={() => { setBienvenida(true); cerrar(); }}>Cómo se usa</button>
              {podadas > 0 && (
                <>
                  <p className="titulo-menu">Árbol</p>
                  <div className="selector-modo" role="group" aria-label="Qué árbol ver">
                    {(["vivo", "podadas", "ambos"] as const).map((q) => (
                      <button
                        key={q}
                        className={queArbol === q ? "activo" : ""}
                        onClick={() => {
                          setQueArbol(q);
                          if (q === "podadas") irA(VISTAS.find((v) => v.nombre === "Podadas")!);
                          if (q === "vivo") irA(VISTAS.find((v) => v.nombre === "Copa")!);
                        }}
                      >
                        {q === "vivo" ? "Vivo" : q === "podadas" ? "Podadas" : "Ambos"}
                      </button>
                    ))}
                  </div>
                </>
              )}
              {miArbol && (
                <>
                  <p className="titulo-menu">Datos</p>
                  <div className="selector-modo" role="group" aria-label="Qué datos ver">
                    <button className={modo === "demo" ? "activo" : ""} onClick={() => { cambiarModo("demo"); cerrar(); }}>Demo</button>
                    <button className={modo === "mio" ? "activo" : ""} onClick={() => { cambiarModo("mio"); cerrar(); }}>Mi árbol</button>
                  </div>
                </>
              )}
              <button className="boton chico" onClick={() => { setAbiertos(new Set()); cerrar(); }}>Cerrar todas las ramas gruesas</button>
              <label className="check">
                <input type="checkbox" checked={mostrarEtiquetas} onChange={() => setMostrarEtiquetas((v) => !v)} />
                Mostrar nombres en el árbol
              </label>
              {modo === "demo" && (
                <button className="boton chico" onClick={() => { setDatosDemo(datosDemo); seleccionar(null); cerrar(); }}>Reiniciar demo</button>
              )}
            </>
          )}
        </Desplegable>

        {miArbol ? (
          <Desplegable etiqueta="Mis mails">
            {(cerrar) => (
              <>
                <p className="tenue">{miArbol.email} · escaneado el {miArbol.fecha.split("-").reverse().join("/")}</p>
                <button
                  className="boton chico principal"
                  onClick={() => { cerrar(); conectarGmail(); }}
                  disabled={!gmailAqui || !!(escaneo && !escaneo.error && !escaneo.resumen)}
                  title={gmailAqui ? "Lee solo encabezados. El permiso se revoca al terminar." : "Disponible en la versión publicada del sitio"}
                >
                  Volver a escanear con Gmail
                </button>
                <button className="boton chico" onClick={() => { cerrar(); setImportar(true); }} disabled={!!(escaneo && !escaneo.error && !escaneo.resumen)}>
                  Actualizar con un archivo .mbox
                </button>
                <small className="tenue">Verifica bajas, recupera tus cartas de Enviados y detecta respuestas.</small>
                <p className="titulo-menu">Respaldo</p>
                <small className="tenue">Tu árbol vive solo en este navegador: recargar no lo borra, pero limpiar el navegador o cambiar de computadora sí.</small>
                <button className="boton chico" onClick={() => { exportarInforme(); cerrar(); }} disabled={modo !== "mio"}>Descargar informe de pedidos (.csv)</button>
                <button className="boton chico" onClick={() => { exportarRespaldo(); cerrar(); }}>Descargar respaldo (.json)</button>
                <button className="boton chico" onClick={() => archivoRespaldo.current?.click()}>Importar respaldo…</button>
                <p className="titulo-menu">Privacidad</p>
                <button className="boton chico peligro" onClick={() => { cerrar(); borrarMisDatos(); }}>Borrar mis datos de este navegador</button>
              </>
            )}
          </Desplegable>
        ) : (
          <>
            <button
              className="boton chico principal"
              onClick={conectarGmail}
              disabled={!gmailAqui || !!(escaneo && !escaneo.error && !escaneo.resumen)}
              title={gmailAqui ? "Lee solo encabezados de las pestañas de empresas. El permiso se revoca al terminar." : "Disponible en la versión publicada del sitio"}
            >
              Armar mi árbol con Gmail
            </button>
            <button className="boton chico principal" onClick={() => setImportar(true)} title="Sin conectar tu cuenta: bajás tus mails y se leen en tu navegador">
              Usar un archivo de mis mails
            </button>
            <button className="boton chico" onClick={() => archivoRespaldo.current?.click()} title="Recuperar un árbol desde un respaldo .json">Importar respaldo</button>
          </>
        )}
        <input ref={archivoRespaldo} type="file" accept="application/json,.json" hidden onChange={(e) => { importarRespaldo(e.target.files?.[0]); e.target.value = ""; }} />
      </div>

      {bienvenida && (
        <Bienvenida
          gmailDisponible={gmailAqui}
          onGmail={conectarGmail}
          onArchivo={() => setImportar(true)}
          onEjemplo={() => cambiarModo("demo")}
          onCerrar={() => setBienvenida(false)}
        />
      )}

      {importar && <ImportarCorreo onArchivo={usarArchivo} onCerrar={() => setImportar(false)} ocupado={!!(escaneo && !escaneo.error && !escaneo.resumen)} />}

      {seguimiento && (
        <Seguimiento
          filas={filas}
          onIr={(id) => { setSeguimiento(false); elegir(id); }}
          onCerrar={() => setSeguimiento(false)}
          onDescargar={modo === "mio" ? exportarInforme : undefined}
        />
      )}

      {cambios && !escaneo && (
        <div className="escaneo que-cambio" role="status">
          <button className="cerrar" onClick={() => setCambios(null)} aria-label="Cerrar">×</button>
          <p><strong>Escaneo terminado: qué cambió desde el anterior</strong></p>
          {cambios.length === 0 ? (
            <p className="tenue">Ninguna novedad en tus pedidos: lo que estaba esperando sigue en plazo.</p>
          ) : (
            <ul>
              {cambios.map((c) => (
                <li key={c.id + c.tipo} className={c.tipo}>
                  <button className="link" onClick={() => elegir(c.id)}>{c.etiqueta}</button> {TEXTO_CAMBIO[c.tipo]}
                </li>
              ))}
            </ul>
          )}
          {filas.length > 0 && (
            <button className="boton chico" onClick={() => { setSeguimiento(true); setCambios(null); }}>
              Ver el seguimiento completo{faltan ? ` (${faltan} por hacer)` : ""}
            </button>
          )}
        </div>
      )}

      {escaneo && (
        <div className="escaneo" role="status" aria-live="polite">
          {escaneo.error || escaneo.resumen ? (
            <>
              <p className={escaneo.error ? "error" : "advertencia"}>{escaneo.error ?? escaneo.resumen}</p>
              <button className="boton chico" onClick={() => setEscaneo(null)}>Cerrar</button>
            </>
          ) : (
            <>
              <p>
                {!p || p.etapa === "permiso"
                  ? "Esperando tu permiso en la ventana de Google…"
                  : p.etapa === "listando"
                    ? "Buscando mails en Notificaciones, Promociones y Social…"
                    : p.etapa === "cartas"
                      ? "Buscando tus cartas de borrado en Enviados y si las empresas respondieron…"
                    : p.etapa === "cerrando"
                      ? "Listo. Revocando el permiso de Google…"
                    : p.etapa === "archivo"
                      ? `Leyendo tu archivo: ${Math.round(p.leidos / 1048576).toLocaleString("es-AR")} de ${Math.round(p.total / 1048576).toLocaleString("es-AR")} MB · ${(p.mensajes ?? 0).toLocaleString("es-AR")} mails${p.empresas ? ` · ${p.empresas} remitentes` : ""}`
                      : `Leyendo encabezados: ${p.leidos.toLocaleString("es-AR")} de ${p.total.toLocaleString("es-AR")} mails · ${p.empresas} empresas`}
              </p>
              {(p?.etapa === "leyendo" || p?.etapa === "archivo") && (
                <div className="barra"><i style={{ width: `${(p.leidos / Math.max(1, p.total)) * 100}%` }} /></div>
              )}
              <p className="tenue">
                {p?.etapa === "archivo"
                  ? "Solo encabezados (remitente, asunto y fecha), en tu navegador. El archivo no se sube a ningún lado."
                  : "Solo encabezados (remitente, asunto y fecha). Tu pestaña Principal no se lee; de Enviados solo se miran las cartas con código [TMD-…]."}
              </p>
              <button className="boton chico" onClick={() => (cancelar.current = true)}>Detener</button>
            </>
          )}
        </div>
      )}

      <footer className="leyenda">
        <div>
          <b>Raíces y hojas · tus datos</b>
          {ORDEN_FAMILIAS.map((f) => (
            <span key={f}>
              <i style={{ background: COLOR_FAMILIA[f], boxShadow: `0 0 8px ${COLOR_FAMILIA[f]}` }} />
              {NOMBRE_FAMILIA[f]}
            </span>
          ))}
        </div>
        <div>
          <b>Ramas · estado del pedido</b>
          {ESTADOS.map((e) => (
            <span key={e}>
              <i className="rombo" style={{ background: COLOR_ESTADO[e], boxShadow: `0 0 8px ${COLOR_ESTADO[e]}` }} />
              {ETIQUETA_ESTADO[e]}
            </span>
          ))}
          <span className="tenue">· rama gruesa: se los diste vos · punteada: llegaron por terceros</span>
        </div>
        {podadas > 0 && (
          <div>
            <b>Árbol seco · borrado</b>
            {(Object.keys(ETIQUETA_BORRADO) as (keyof typeof ETIQUETA_BORRADO)[]).map((k) => (
              <span key={k}>
                <i className="rombo" style={{ background: COLOR_BORRADO[k], boxShadow: `0 0 8px ${COLOR_BORRADO[k]}` }} />
                {ETIQUETA_BORRADO[k]}
              </span>
            ))}
          </div>
        )}
      </footer>

      {podaAbierta ? (
        <Poda
          bolsa={bolsa}
          borradoDe={(id) => estadoBorrado(accionesDe(id))}
          nodoDe={(id) => arbol.nodos.find((n) => n.id === id)}
          planDe={planDe}
          cartaDe={cartaDe}
          candidatosDe={candidatosDe}
          formularioDe={formularioDe}
          entidadDe={(id) => catalogo.entidades.find((e) => e.id === id)}
          dominioDe={dominioDe}
          retencionDe={retencionDe}
          esDemo={modo === "demo"}
          cuenta={modo === "mio" ? miArbol?.email ?? "" : ""}
          nombre={nombre}
          onNombre={cambiarNombre}
          onQuitar={(id) => setBolsa((b) => b.filter((x) => x !== id))}
          onVaciar={() => setBolsa([])}
          onBajaRegistrada={bajaRegistrada}
          onReclamoRegistrado={reclamoRegistrado}
          onSeleccionar={(id) => elegir(id)}
          onMinimizar={() => setPodaAbierta(false)}
        />
      ) : (
        bolsa.length > 0 && (
          <button className="pastilla-poda" onClick={() => setPodaAbierta(true)}>
            ✂ Lista de poda · {bolsa.length}
          </button>
        )
      )}

      {nodo && (
        <PanelNodo
          nodo={nodo}
          arbol={arbol}
          catalogo={catalogo}
          datos={datos}
          aviso={aviso}
          modo={modo}
          onBorrar={borrar}
          onDescartar={descartar}
          onSeleccionar={elegir}
          abierto={vista.abiertos.has(nodo.id)}
          onAlternarGrupo={alternarGrupo}
          bolsa={bolsaSet}
          onAlternarBolsa={alternarBolsa}
          onCerrar={() => seleccionar(null)}
          remitente={remitenteDe?.get(nodo.entidad_id ?? "")}
          cuenta={modo === "mio" ? miArbol?.email ?? "" : ""}
          conPoda={podaAbierta}
          onClasificar={modo === "mio" ? clasificar : undefined}
          onMoverCategoria={modo === "mio" ? moverCategoria : undefined}
          nombre={nombre}
          onAgregarABolsa={agregarABolsa}
          filtraciones={nodo.nivel === "rama" ? filtracionesDe(nodo.dominio) : null}
          acciones={
            nodo.nivel === "rama"
              ? {
                  plan: planDe(nodo.id),
                  borrado: estadoBorrado(accionesDe(nodo.id)),
                  carta: () => cartaDe(nodo.id),
                  candidatos: candidatosDe(nodo.id),
                  formulario: formularioDe(nodo.id),
                  entidad: catalogo.entidades.find((e) => e.id === nodo.id),
                  borrarCuenta: borrarCuentaDe(nodo.id),
                  dominio: dominioDe(nodo.id),
                  retencion: retencionDe(nodo.id),
                  esDemo: modo === "demo",
                  cuenta: modo === "mio" ? miArbol?.email ?? "" : "",
                  nombre,
                  onNombre: cambiarNombre,
                  onBajaRegistrada: bajaRegistrada,
                  onReclamoRegistrado: reclamoRegistrado,
                }
              : undefined
          }
        />
      )}
    </div>
  );
}
