/**
 * Lista y filtros: la forma práctica de trabajar con muchas empresas.
 * El 3D muestra el panorama; acá se busca, se filtra y se ordena por prioridad.
 */
import type { Relacion } from "../modelo/esquemas";
import type { EstadoVisual, Nodo } from "../modelo/arbol";
import { NOMBRE_CATEGORIA, NOMBRE_FAMILIA, ORDEN_FAMILIAS, type Familia } from "../modelo/datos";
import { nivel } from "../modelo/prioridad";
import { hayFiltros, SIN_FILTROS, type Filtros } from "../modelo/vista";
import { COLOR_ESTADO, COLOR_FAMILIA, ETIQUETA_ESTADO } from "../escena/colores";

const ESTADOS: EstadoVisual[] = ["sin_accion", "en_proceso", "vencido", "retenido", "parcial", "asegurado", "rechazado", "resuelto"];
const RELACIONES: { valor: Relacion; nombre: string }[] = [
  { valor: "cuenta", nombre: "Cuentas" },
  { valor: "compras", nombre: "Compras" },
  { valor: "suscripcion", nombre: "Suscripciones" },
  { valor: "laboral", nombre: "Laboral" },
  { valor: "seguridad", nombre: "Alertas de seguridad" },
];
const MAX_LISTA = 120;

interface Props {
  filtros: Filtros;
  coincidencias: Nodo[];
  total: number;
  hojasDe: (ramaId: string) => Nodo[];
  onFiltros: (f: Filtros) => void;
  onSeleccionar: (id: string) => void;
  onCerrar: () => void;
}

function alternar<T>(lista: T[], valor: T): T[] {
  return lista.includes(valor) ? lista.filter((v) => v !== valor) : [...lista, valor];
}

export function Explorador({ filtros, coincidencias, total, hojasDe, onFiltros, onSeleccionar, onCerrar }: Props) {
  const set = (cambio: Partial<Filtros>) => onFiltros({ ...filtros, ...cambio });

  return (
    <aside className="explorador" aria-label="Lista y filtros">
      <button className="cerrar" onClick={onCerrar} aria-label="Cerrar lista">×</button>
      <h2>Lista y filtros</h2>
      <input
        type="search"
        className="buscador"
        placeholder="Buscar empresa…"
        value={filtros.busqueda}
        onChange={(e) => set({ busqueda: e.target.value })}
        aria-label="Buscar empresa"
      />

      <h3>Estado</h3>
      <div className="chips">
        {ESTADOS.map((e) => (
          <button
            key={e}
            className={`chip-filtro ${filtros.estados.includes(e) ? "activo" : ""}`}
            style={{ "--c": COLOR_ESTADO[e] } as React.CSSProperties}
            aria-pressed={filtros.estados.includes(e)}
            onClick={() => set({ estados: alternar(filtros.estados, e) })}
          >
            {ETIQUETA_ESTADO[e]}
          </button>
        ))}
      </div>

      <h3>Relación</h3>
      <div className="chips">
        {RELACIONES.map((r) => (
          <button
            key={r.valor}
            className={`chip-filtro ${filtros.relaciones.includes(r.valor) ? "activo" : ""}`}
            aria-pressed={filtros.relaciones.includes(r.valor)}
            onClick={() => set({ relaciones: alternar(filtros.relaciones, r.valor) })}
          >
            {r.nombre}
          </button>
        ))}
      </div>

      <h3>Tiene datos de…</h3>
      <div className="chips">
        {ORDEN_FAMILIAS.map((f: Familia) => (
          <button
            key={f}
            className={`chip-filtro ${filtros.familias.includes(f) ? "activo" : ""}`}
            style={{ "--c": COLOR_FAMILIA[f] } as React.CSSProperties}
            aria-pressed={filtros.familias.includes(f)}
            onClick={() => set({ familias: alternar(filtros.familias, f) })}
          >
            {NOMBRE_FAMILIA[f]}
          </button>
        ))}
      </div>

      <label className="check">
        <input type="checkbox" checked={filtros.soloPrioridadAlta} onChange={(e) => set({ soloPrioridadAlta: e.target.checked })} />
        Solo prioridad alta
      </label>

      <div className="resumen-lista">
        <span>
          {coincidencias.length} de {total} empresas · ordenadas por prioridad
        </span>
        {hayFiltros(filtros) && (
          <button className="link" onClick={() => onFiltros(SIN_FILTROS)}>Limpiar filtros</button>
        )}
      </div>

      <ul className="lista-empresas">
        {coincidencias.slice(0, MAX_LISTA).map((r) => {
          const nv = nivel(r.prioridad);
          return (
            <li key={r.id}>
              <button onClick={() => onSeleccionar(r.id)}>
                <span className={`prioridad ${nv}`} title={`Prioridad ${nv} (${r.prioridad} puntos)`}>{nv}</span>
                <span className="nombre-empresa">
                  {r.etiqueta}
                  <small>{r.categoria ? NOMBRE_CATEGORIA[r.categoria] : ""}</small>
                </span>
                <span className="puntos-datos" aria-label="Datos que tiene">
                  {hojasDe(r.id).map((h) => (
                    <i key={h.id} style={{ background: h.cae ? "#5b6478" : COLOR_FAMILIA[h.familia!] }} title={h.dato ?? ""} />
                  ))}
                </span>
                <i className="rombo-estado" style={{ background: COLOR_ESTADO[r.estado] }} title={ETIQUETA_ESTADO[r.estado]} />
              </button>
            </li>
          );
        })}
      </ul>
      {coincidencias.length > MAX_LISTA && (
        <p className="tenue">Mostrando las {MAX_LISTA} más prioritarias. Usá el buscador para encontrar el resto.</p>
      )}
      {coincidencias.length === 0 && <p className="tenue">Ninguna empresa cumple estos filtros.</p>}
    </aside>
  );
}
