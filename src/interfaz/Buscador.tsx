/**
 * Buscador siempre visible: escribís "merca" y te lleva a la rama de Mercado Libre.
 * Busca por nombre, dominio y direcciones de mail (a veces el remitente se llama distinto que la marca).
 * Incluye las ramas podadas. Si no está en tu árbol, ofrece buscar en Gmail.
 */
import { useMemo, useState } from "react";
import type { Nodo } from "../modelo/arbol";
import type { Remitente } from "../escaneo/clasificador";

interface Props {
  ramas: Nodo[];
  remitenteDe: Map<string, Remitente> | null;
  cuenta: string;
  onElegir: (id: string) => void;
}

const normalizar = (t: string) => t.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
const MAX = 8;

export function Buscador({ ramas, remitenteDe, cuenta, onElegir }: Props) {
  const [texto, setTexto] = useState("");
  const [activo, setActivo] = useState(0);
  const [abierto, setAbierto] = useState(false);

  const resultados = useMemo(() => {
    const q = normalizar(texto.trim());
    if (!q) return [];
    return ramas
      .map((r) => {
        const rem = remitenteDe?.get(r.id);
        const nombre = normalizar(r.etiqueta);
        const extra = [rem?.dominio ?? "", ...(rem?.direcciones ?? []), ...(rem?.nombres ?? [])].map(normalizar);
        const puntos = nombre.startsWith(q) ? 3 : nombre.includes(q) ? 2 : extra.some((e) => e.includes(q)) ? 1 : 0;
        return { r, rem, puntos };
      })
      .filter((x) => x.puntos > 0)
      .sort((a, b) => b.puntos - a.puntos || b.r.prioridad - a.r.prioridad)
      .slice(0, MAX);
  }, [texto, ramas, remitenteDe]);

  const elegir = (id: string) => {
    onElegir(id);
    setTexto("");
    setAbierto(false);
  };
  const enlaceGmail = `https://mail.google.com/mail/${cuenta ? `?authuser=${encodeURIComponent(cuenta)}` : ""}#search/${encodeURIComponent(texto.trim())}`;

  return (
    <div className="buscador-global" role="search">
      <input
        className="buscador"
        value={texto}
        placeholder="Buscar empresa (ej. mercadolibre)"
        aria-label="Buscar una empresa en el árbol"
        onChange={(e) => { setTexto(e.target.value); setActivo(0); setAbierto(true); }}
        onFocus={() => setAbierto(true)}
        onBlur={() => setTimeout(() => setAbierto(false), 150)}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown") { e.preventDefault(); setActivo((i) => Math.min(i + 1, resultados.length - 1)); }
          else if (e.key === "ArrowUp") { e.preventDefault(); setActivo((i) => Math.max(i - 1, 0)); }
          else if (e.key === "Enter" && resultados[activo]) elegir(resultados[activo].r.id);
          else if (e.key === "Escape") { setTexto(""); (e.target as HTMLInputElement).blur(); }
        }}
      />
      {abierto && texto.trim() && (
        <ul className="sugerencias" role="listbox">
          {resultados.map(({ r, rem }, i) => (
            <li key={r.id} role="option" aria-selected={i === activo}>
              <button className={i === activo ? "activo" : ""} onMouseDown={(e) => e.preventDefault()} onClick={() => elegir(r.id)}>
                <span>{r.etiqueta}</span>
                <small>{rem?.dominio ?? ""}{r.podada ? " · podada" : ""}</small>
              </button>
            </li>
          ))}
          {resultados.length === 0 && (
            <li className="sin-resultados">
              <span className="tenue">No está en tu árbol.</span>{" "}
              <a className="link" href={enlaceGmail} target="_blank" rel="noopener noreferrer" onMouseDown={(e) => e.preventDefault()}>
                Buscar «{texto.trim()}» en Gmail ↗
              </a>
            </li>
          )}
        </ul>
      )}
    </div>
  );
}
