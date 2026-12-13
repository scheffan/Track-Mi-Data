/**
 * Lista y filtros: la forma práctica de trabajar con muchas empresas.
 * El 3D muestra el panorama; acá se busca, se filtra y se ordena por prioridad.
 */
import { useEffect, useRef } from "react";
import type { Relacion } from "../modelo/esquemas";
import type { EstadoVisual, Nodo } from "../modelo/arbol";
import { NOMBRE_CATEGORIA, NOMBRE_FAMILIA, ORDEN_CATEGORIAS, ORDEN_FAMILIAS, type Familia } from "../modelo/datos";
import { nivel } from "../modelo/prioridad";
import { hayFiltros, SIN_FILTROS, type Filtros } from "../modelo/vista";
import { COLOR_ESTADO, COLOR_FAMILIA, ETIQUETA_BORRADO, ETIQUETA_ESTADO } from "../escena/colores";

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
  seleccion: string | null;
  bolsa: Set<string>;
  onAlternarBolsa: (id: string) => void;
  onAgregarABolsa: (ids: string[]) => void;
  /** Tu cuenta de Gmail, para buscar ahí lo que no está en el árbol. */
  cuenta: string;
  /** Categorías que tienen al menos una empresa (para no mostrar filtros vacíos). */
  categoriasPresentes: Set<string>;
  /** ¿Tuvo una filtración conocida? (Have I Been Pwned). Sin la lista cargada, no se muestra el filtro. */
  filtrada?: (rama: Nodo) => boolean;
  /** Botón de Have I Been Pwned: cuándo se bajó la lista y cuántas empresas tuyas aparecen. */
  filtraciones: { bajada: string | null; empresas: number; buscando: boolean; error: string | null; onBuscar: () => void };
}

function alternar<T>(lista: T[], valor: T): T[] {
  return lista.includes(valor) ? lista.filter((v) => v !== valor) : [...lista, valor];
}

export function Explorador(props: Props) {
  const { filtros, coincidencias, total, hojasDe, onFiltros, onSeleccionar, onCerrar, seleccion, bolsa, onAlternarBolsa, onAgregarABolsa, cuenta, categoriasPresentes, filtrada, filtraciones } = props;
  const set = (cambio: Partial<Filtros>) => onFiltros({ ...filtros, ...cambio });
  const lista = useRef<HTMLUListElement>(null);

  // Al moverse con las flechas, la empresa elegida queda siempre a la vista en la lista.
  useEffect(() => {
    lista.current?.querySelector(".elegida")?.scrollIntoView({ block: "nearest" });
  }, [seleccion]);

  return (
    <aside className="explorador" aria-label="Lista y filtros">
      <button className="cerrar" onClick={onCerrar} aria-label="Cerrar lista">×</button>
      <h2>Lista y filtros</h2>
      <input
        type="search"
        className="buscador"
        placeholder="Buscar empresa o dominio (ej. mercadolibre)"
        value={filtros.busqueda}
        onChange={(e) => set({ busqueda: e.target.value })}
        onKeyDown={(e) => {
          // Enter: ir directo al primer resultado.
          if (e.key === "Enter" && coincidencias[0]) onSeleccionar(coincidencias[0].id);
        }}
        aria-label="Buscar empresa"
      />
      {filtros.busqueda.trim() && coincidencias.length === 0 && (
        <p className="tenue sin-resultados">
          No está en tu árbol.{" "}
          <a
            className="link"
            href={`https://mail.google.com/mail/${cuenta ? `?authuser=${encodeURIComponent(cuenta)}` : ""}#search/${encodeURIComponent(filtros.busqueda.trim())}`}
            target="_blank"
            rel="noopener noreferrer"
          >
            Buscar «{filtros.busqueda.trim()}» en Gmail ↗
          </a>
        </p>
      )}

      <h3>Categoría</h3>
      <div className="chips">
        {ORDEN_CATEGORIAS.filter((c) => categoriasPresentes.has(c)).map((c) => (
          <button
            key={c}
            className={`chip-filtro ${filtros.categorias?.includes(c) ? "activo" : ""}`}
            style={{ "--c": c === "salud" ? "#ff8a1f" : "#00e5ff" } as React.CSSProperties}
            aria-pressed={!!filtros.categorias?.includes(c)}
            onClick={() => set({ categorias: alternar(filtros.categorias ?? [], c) })}
          >
            {NOMBRE_CATEGORIA[c]}
          </button>
        ))}
      </div>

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
      <label className="check">
        <input type="checkbox" checked={filtros.soloPublicidad} onChange={(e) => set({ soloPublicidad: e.target.checked })} />
        Solo publicidad (sin cuenta, compras ni procesos laborales)
      </label>
      <label className="check">
        <input type="checkbox" checked={!!filtros.podadasConDatos} onChange={(e) => set({ podadasConDatos: e.target.checked })} />
        Podadas que todavía tienen mis datos
      </label>
      <div className="buscar-filtraciones">
        <button className="boton chico" onClick={filtraciones.onBuscar} disabled={filtraciones.buscando}>
          {filtraciones.buscando ? "Buscando…" : filtraciones.bajada ? "⚠ Actualizar filtraciones" : "⚠ Buscar filtraciones conocidas"}
        </button>
        <small className="tenue">
          {filtraciones.bajada
            ? `Lista de Have I Been Pwned del ${filtraciones.bajada.split("-").reverse().join("/")}: ${filtraciones.empresas} de tus empresas tuvieron una filtración.`
            : "Baja la lista pública de Have I Been Pwned. Ellos ven tu IP, pero no tu mail ni tus empresas: el cruce se hace acá."}
        </small>
        {filtraciones.error && <small className="error">{filtraciones.error}</small>}
      </div>
      {filtrada && (
        <label className="check">
          <input type="checkbox" checked={!!filtros.soloFiltradas} onChange={(e) => set({ soloFiltradas: e.target.checked })} />
          Tuvieron una filtración conocida
        </label>
      )}

      <div className="resumen-lista">
        <span>
          {coincidencias.length} de {total} empresas · ordenadas por prioridad
        </span>
        {hayFiltros(filtros) && (
          <button className="link" onClick={() => onFiltros(SIN_FILTROS)}>Limpiar filtros</button>
        )}
      </div>

      {coincidencias.length > 0 && (
        <button className="boton chico agregar-todas" onClick={() => onAgregarABolsa(coincidencias.map((r) => r.id))}>
          ✂ Sumar {hayFiltros(filtros) ? "las" : "todas las"} {coincidencias.length} a la lista de poda
        </button>
      )}
      <p className="tenue atajos">↑ ↓ recorrer · Espacio o Ctrl+clic: sumar a la poda</p>

      <ul className="lista-empresas" ref={lista}>
        {[
          ...coincidencias.filter((r) => !r.podada),
          ...coincidencias.filter((r) => r.podada).sort((a, b) => (a.categoria ?? "").localeCompare(b.categoria ?? "") || b.prioridad - a.prioridad),
        ].slice(0, MAX_LISTA).map((r, i, todas) => {
          const nv = nivel(r.prioridad);
          return (
            <li key={r.id} className={`${seleccion === r.id ? "elegida" : ""} ${bolsa.has(r.id) ? "en-bolsa" : ""} ${r.podada ? "podada" : ""} ${r.podada && !todas[i - 1]?.podada ? "primera-podada" : ""}`}>
              <input
                type="checkbox"
                className="casilla"
                checked={bolsa.has(r.id)}
                onChange={() => onAlternarBolsa(r.id)}
                aria-label={`Sumar ${r.etiqueta} a la lista de poda`}
              />
              <button onClick={(e) => (e.ctrlKey || e.metaKey ? onAlternarBolsa(r.id) : onSeleccionar(r.id))}>
                <span className={`prioridad ${nv}`} title={`Prioridad ${nv} (${r.prioridad} puntos)`}>{nv}</span>
                <span className="nombre-empresa">
                  {r.etiqueta}
                  {filtrada?.(r) && <span className="marca-filtracion" title="Tuvo una filtración conocida (Have I Been Pwned)"> ⚠</span>}
                  <small>{r.podada ? `✂ ${r.categoria ? NOMBRE_CATEGORIA[r.categoria] : ""} · ${ETIQUETA_BORRADO[r.borrado.tipo]}` : r.categoria ? NOMBRE_CATEGORIA[r.categoria] : ""}</small>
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
