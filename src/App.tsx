import { useEffect, useMemo, useRef, useState } from "react";
import { cargarCatalogo, cargarDatasetFicticio } from "./modelo/catalogo";
import { construirArbol, type EstadoVisual } from "./modelo/arbol";
import type { DatoExpuesto } from "./modelo/esquemas";
import { NOMBRE_FAMILIA, ORDEN_FAMILIAS } from "./modelo/datos";
import { simularBorrado } from "./modelo/simulacion";
import { armarMiArbol, borrarMiArbol, cargarMiArbol, guardarMiArbol, type MiArbolGuardado } from "./modelo/miArbol";
import { escanearGmail, type ProgresoGmail } from "./conexiones/escaneoGmail";
import { gmailDisponibleAqui } from "./config";
import { Escena } from "./escena/Escena";
import type { PedidoCamara } from "./escena/Camara";
import type { Vec3 } from "./escena/disposicion";
import { COLOR_ESTADO, COLOR_FAMILIA, ETIQUETA_ESTADO } from "./escena/colores";
import { PanelNodo } from "./interfaz/PanelNodo";
import { Explorador } from "./interfaz/Explorador";
import { calcularVista, SIN_FILTROS, type Filtros } from "./modelo/vista";

const catalogoDemo = cargarCatalogo(true);
const catalogoReal = cargarCatalogo(false);
const datosDemo = cargarDatasetFicticio();
const hoy = () => new Date().toISOString().slice(0, 10);

/** Vistas rápidas: a dónde mira la cámara y desde qué distancia. */
const VISTAS: { nombre: string; objetivo: Vec3; distancia: number; altura?: number }[] = [
  { nombre: "Copa", objetivo: [0, 8.5, 0], distancia: 15, altura: 4 },
  { nombre: "Tronco", objetivo: [0, 3, 0], distancia: 13 },
  { nombre: "Raíces", objetivo: [0, -2.5, 0], distancia: 9, altura: 5 },
  { nombre: "Todo", objetivo: [0, 4.5, 0], distancia: 26 },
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
  const cancelar = useRef(false);

  const { catalogo, datos } = useMemo(() => {
    if (modo === "mio" && miArbol) return armarMiArbol(miArbol, catalogoReal);
    return { catalogo: catalogoDemo, datos: datosDemoActuales };
  }, [modo, miArbol, datosDemoActuales]);

  const arbol = useMemo(() => construirArbol(catalogo, datos), [catalogo, datos]);
  const vista = useMemo(() => calcularVista(arbol, abiertos, filtros), [arbol, abiertos, filtros]);
  const nodo = seleccion ? arbol.nodos.find((n) => n.id === seleccion) ?? null : null;
  const hojas = arbol.nodos.filter((n) => n.nivel === "hoja");
  const caidas = hojas.filter((n) => n.cae).length;
  const empresas = arbol.nodos.filter((n) => n.nivel === "rama").length;
  const hojasDe = (ramaId: string) => hojas.filter((h) => h.entidad_id === ramaId);

  /** Cambiar de árbol (demo / mío) vuelve a la vista automática. */
  const cambiarModo = (m: "demo" | "mio") => {
    setModo(m);
    setAbiertos(null);
    setFiltros(SIN_FILTROS);
    seleccionar(null);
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

  /** Al elegir algo: una rama gruesa se abre o cierra; una empresa abre su rama gruesa. */
  const elegir = (id: string | null) => {
    seleccionar(id);
    if (!id) return;
    const n = arbol.nodos.find((x) => x.id === id);
    if (!n) return;
    if (n.nivel === "grupo") alternarGrupo(id);
    else if ((n.nivel === "rama" || n.nivel === "hoja") && n.grupo && !vista.abiertos.has(n.grupo)) {
      setAbiertos(new Set([...vista.abiertos, n.grupo]));
    }
  };

  const irA = (v: (typeof VISTAS)[number]) =>
    setPedidoCamara({ n: Date.now(), tipo: "ir", objetivo: v.objetivo, distancia: v.distancia, altura: v.altura });
  const mover = (dy: number) => setPedidoCamara({ n: Date.now(), tipo: "mover", dy });

  useEffect(() => {
    const alApretar = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement) return;
      if (e.key === "ArrowUp" || e.key === "w" || e.key === "W") mover(PASO_VERTICAL);
      if (e.key === "ArrowDown" || e.key === "s" || e.key === "S") mover(-PASO_VERTICAL);
    };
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

  const descartar = (entidadId: string) => {
    if (!miArbol) return;
    setMiArbol({ ...miArbol, descartadas: [...miArbol.descartadas, entidadId] });
    seleccionar(null);
  };

  const conectarGmail = async () => {
    cancelar.current = false;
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
      setMiArbol({ ...base, email: r.email, remitentes: r.remitentes });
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
        />
      )}

      <nav className={`navegador ${explorador ? "oculto" : ""}`} aria-label="Moverse por el árbol">
        <button className="nav-flecha" onClick={() => mover(PASO_VERTICAL)} aria-label="Subir">▲</button>
        {VISTAS.map((v) => (
          <button key={v.nombre} className="nav-vista" onClick={() => irA(v)}>{v.nombre}</button>
        ))}
        <button className="nav-flecha" onClick={() => mover(-PASO_VERTICAL)} aria-label="Bajar">▼</button>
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
          {empresas} empresas · {caidas} de {hojas.length} copias de tus datos borradas
        </p>
      </header>

      <div className="controles">
        {miArbol && (
          <div className="selector-modo" role="group" aria-label="Qué árbol ver">
            <button className={modo === "demo" ? "activo" : ""} onClick={() => cambiarModo("demo")}>Demo</button>
            <button className={modo === "mio" ? "activo" : ""} onClick={() => cambiarModo("mio")}>Mi árbol</button>
          </div>
        )}
        <button
          className="boton chico principal"
          onClick={conectarGmail}
          disabled={!gmailAqui || !!(escaneo && !escaneo.error && !escaneo.resumen)}
          title={gmailAqui ? "Lee solo encabezados de las pestañas de empresas. El permiso se revoca al terminar." : "Disponible en la versión publicada del sitio"}
        >
          {miArbol ? "Volver a escanear Gmail" : "Armar mi árbol con Gmail"}
        </button>
        <button className={`boton chico ${explorador ? "activo" : ""}`} onClick={() => setExplorador((v) => !v)}>
          Lista y filtros{vista.coincidencias.length !== empresas ? ` (${vista.coincidencias.length})` : ""}
        </button>
        <button className="boton chico" onClick={() => setMostrarEtiquetas((v) => !v)}>
          {mostrarEtiquetas ? "Ocultar nombres" : "Mostrar nombres"}
        </button>
        {modo === "demo" ? (
          <button className="boton chico" onClick={() => { setDatosDemo(datosDemo); seleccionar(null); }}>Reiniciar demo</button>
        ) : (
          <button className="boton chico peligro" onClick={borrarMisDatos}>Borrar mis datos</button>
        )}
      </div>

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
                    : p.etapa === "cerrando"
                      ? "Listo. Revocando el permiso de Google…"
                      : `Leyendo encabezados: ${p.leidos.toLocaleString("es-AR")} de ${p.total.toLocaleString("es-AR")} mails · ${p.empresas} empresas`}
              </p>
              {p?.etapa === "leyendo" && (
                <div className="barra"><i style={{ width: `${(p.leidos / Math.max(1, p.total)) * 100}%` }} /></div>
              )}
              <p className="tenue">Solo encabezados (remitente, asunto y fecha). Tu pestaña Principal no se lee.</p>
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
      </footer>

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
          onCerrar={() => seleccionar(null)}
        />
      )}
    </div>
  );
}
