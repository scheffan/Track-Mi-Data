import { useEffect, useMemo, useState } from "react";
import { cargarCatalogo, cargarDatasetFicticio } from "./modelo/catalogo";
import { construirArbol, type EstadoVisual } from "./modelo/arbol";
import type { DatoExpuesto } from "./modelo/esquemas";
import { NOMBRE_FAMILIA, ORDEN_FAMILIAS } from "./modelo/datos";
import { simularBorrado } from "./modelo/simulacion";
import { Escena } from "./escena/Escena";
import type { PedidoCamara } from "./escena/Camara";
import type { Vec3 } from "./escena/disposicion";
import { COLOR_ESTADO, COLOR_FAMILIA, ETIQUETA_ESTADO } from "./escena/colores";
import { PanelNodo } from "./interfaz/PanelNodo";

const catalogo = cargarCatalogo(true);
const datosIniciales = cargarDatasetFicticio();
/** Vistas rápidas: a dónde mira la cámara y desde qué distancia. */
const VISTAS: { nombre: string; objetivo: Vec3; distancia: number; altura?: number }[] = [
  { nombre: "Copa", objetivo: [0, 8.5, 0], distancia: 15, altura: 4 },
  { nombre: "Tronco", objetivo: [0, 3, 0], distancia: 13 },
  { nombre: "Raíces", objetivo: [0, -2.5, 0], distancia: 9, altura: 5 },
  { nombre: "Todo", objetivo: [0, 4.5, 0], distancia: 26 },
];
const PASO_VERTICAL = 1.5;

const ESTADOS: EstadoVisual[] = ["sin_accion", "en_proceso", "vencido", "retenido", "parcial", "asegurado", "rechazado"];

export default function App() {
  const [datos, setDatos] = useState(datosIniciales);
  const [seleccion, setSeleccion] = useState<string | null>(null);
  const [mostrarEtiquetas, setMostrarEtiquetas] = useState(false);
  const [aviso, setAviso] = useState<string | null>(null);
  const [pedidoCamara, setPedidoCamara] = useState<PedidoCamara | null>(null);

  const irA = (v: (typeof VISTAS)[number]) =>
    setPedidoCamara({ n: Date.now(), tipo: "ir", objetivo: v.objetivo, distancia: v.distancia, altura: v.altura });
  const mover = (dy: number) => setPedidoCamara({ n: Date.now(), tipo: "mover", dy });

  // Flechas ↑ ↓ (o W / S) para subir y bajar por el árbol.
  useEffect(() => {
    const alApretar = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement) return;
      if (e.key === "ArrowUp" || e.key === "w" || e.key === "W") mover(PASO_VERTICAL);
      if (e.key === "ArrowDown" || e.key === "s" || e.key === "S") mover(-PASO_VERTICAL);
    };
    window.addEventListener("keydown", alApretar);
    return () => window.removeEventListener("keydown", alApretar);
  }, []);

  const arbol = useMemo(() => construirArbol(catalogo, datos), [datos]);
  const nodo = seleccion ? arbol.nodos.find((n) => n.id === seleccion) ?? null : null;
  const hojas = arbol.nodos.filter((n) => n.nivel === "hoja");
  const caidas = hojas.filter((n) => n.cae).length;

  const seleccionar = (id: string | null) => {
    setSeleccion(id);
    setAviso(null);
  };

  const borrar = (entidadId: string, soloDatos?: DatoExpuesto[]) => {
    const r = simularBorrado(catalogo, datos, entidadId, new Date().toISOString().slice(0, 10), soloDatos);
    if (r.ok) {
      setDatos(r.datos);
      setAviso(soloDatos ? "Hoja borrada: mirá cómo cae." : "Borrado completo: cae todo el follaje.");
    } else {
      setAviso(r.motivo);
    }
  };

  return (
    <div className="app">
      <Escena
        arbol={arbol}
        seleccion={seleccion}
        mostrarEtiquetas={mostrarEtiquetas}
        onSeleccionar={seleccionar}
        pedidoCamara={pedidoCamara}
      />

      <nav className="navegador" aria-label="Moverse por el árbol">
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
        <p>Dónde están tus datos y cómo llegaron ahí · <span className="tenue">demo con datos ficticios</span></p>
        <p className="contador">{caidas} de {hojas.length} copias de tus datos borradas</p>
      </header>

      <div className="controles">
        <button className="boton chico" onClick={() => setMostrarEtiquetas((v) => !v)}>
          {mostrarEtiquetas ? "Ocultar nombres" : "Mostrar nombres"}
        </button>
        <button
          className="boton chico"
          onClick={() => {
            setDatos(datosIniciales);
            seleccionar(null);
          }}
        >
          Reiniciar demo
        </button>
      </div>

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
          onBorrar={borrar}
          onSeleccionar={seleccionar}
          onCerrar={() => seleccionar(null)}
        />
      )}
    </div>
  );
}
