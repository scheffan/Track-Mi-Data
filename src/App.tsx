import { useMemo, useState } from "react";
import { cargarCatalogo, cargarDatasetFicticio } from "./modelo/catalogo";
import { construirArbol, type EstadoVisual } from "./modelo/arbol";
import { simularBorrado } from "./modelo/simulacion";
import { Escena } from "./escena/Escena";
import { COLOR_ESTADO, ETIQUETA_ESTADO } from "./escena/colores";
import { PanelNodo } from "./interfaz/PanelNodo";

const catalogo = cargarCatalogo(true);
const datosIniciales = cargarDatasetFicticio();
const LEYENDA: EstadoVisual[] = ["sin_accion", "en_proceso", "vencido", "retenido", "asegurado", "rechazado", "resuelto"];

export default function App() {
  const [datos, setDatos] = useState(datosIniciales);
  const [seleccion, setSeleccion] = useState<string | null>(null);
  const [mostrarEtiquetas, setMostrarEtiquetas] = useState(false);
  const [aviso, setAviso] = useState<string | null>(null);

  const arbol = useMemo(() => construirArbol(catalogo, datos), [datos]);
  const nodo = seleccion ? arbol.nodos.find((n) => n.id === seleccion) ?? null : null;
  const hojas = arbol.nodos.filter((n) => n.nivel === "hoja");
  const caidas = hojas.filter((n) => n.cae).length;

  const seleccionar = (id: string | null) => {
    setSeleccion(id);
    setAviso(null);
  };

  const borrar = (entidadId: string) => {
    const r = simularBorrado(catalogo, datos, entidadId, new Date().toISOString().slice(0, 10));
    if (r.ok) {
      setDatos(r.datos);
      setAviso("Borrado simulado: mirá cómo cae.");
    } else {
      setAviso(r.motivo);
    }
  };

  return (
    <div className="app">
      <Escena arbol={arbol} seleccion={seleccion} mostrarEtiquetas={mostrarEtiquetas} onSeleccionar={seleccionar} />

      <header className="titulo">
        <h1>Track-Mi-Data</h1>
        <p>Dónde están tus datos y cómo llegaron ahí · <span className="tenue">demo con datos ficticios</span></p>
        <p className="contador">{caidas} de {hojas.length} hojas caídas</p>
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
        {LEYENDA.map((e) => (
          <span key={e}>
            <i style={{ background: COLOR_ESTADO[e], boxShadow: `0 0 8px ${COLOR_ESTADO[e]}` }} />
            {ETIQUETA_ESTADO[e]}
          </span>
        ))}
        <span className="tenue">— línea punteada: camino probable</span>
      </footer>

      {nodo && (
        <PanelNodo
          nodo={nodo}
          catalogo={catalogo}
          datos={datos}
          aviso={aviso}
          onSimularBorrado={borrar}
          onCerrar={() => seleccionar(null)}
        />
      )}
    </div>
  );
}
