/**
 * Vista provisoria de la fase 0: muestra el árbol como lista para verificar los datos.
 * En la fase 1 se reemplaza por la escena 3D, que consume exactamente la misma estructura.
 */
import { cargarCatalogo, cargarDatasetFicticio } from "./modelo/catalogo";
import { construirArbol, type NivelNodo } from "./modelo/arbol";

const arbol = construirArbol(cargarCatalogo(true), cargarDatasetFicticio());

const NIVELES: { nivel: NivelNodo; titulo: string }[] = [
  { nivel: "raiz", titulo: "Raíces: lo que diste a propósito" },
  { nivel: "tronco", titulo: "Tronco: internet e intermediarios" },
  { nivel: "hoja", titulo: "Copa: donde terminaron tus datos" },
];

export default function App() {
  return (
    <main style={{ fontFamily: "monospace", padding: 24, background: "#05060a", color: "#9ff", minHeight: "100vh" }}>
      <h1>Track-Mi-Data · fase 0</h1>
      <p>Datos ficticios de la demo. La escena 3D llega en la fase 1.</p>
      {NIVELES.map(({ nivel, titulo }) => (
        <section key={nivel}>
          <h2>{titulo}</h2>
          <ul>
            {arbol.nodos
              .filter((n) => n.nivel === nivel)
              .map((n) => (
                <li key={n.id}>
                  {n.etiqueta} · {n.estado}
                  {n.cae ? " · (la hoja cae)" : ""}
                </li>
              ))}
          </ul>
        </section>
      ))}
    </main>
  );
}
