/** Botón con menú desplegable. Se cierra al hacer clic afuera o con Esc. */
import { useEffect, useRef, useState, type ReactNode } from "react";

export function Desplegable({ etiqueta, children, principal }: { etiqueta: string; children: (cerrar: () => void) => ReactNode; principal?: boolean }) {
  const [abierto, setAbierto] = useState(false);
  const caja = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!abierto) return;
    const afuera = (e: PointerEvent) => {
      if (caja.current && !caja.current.contains(e.target as Node)) setAbierto(false);
    };
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setAbierto(false);
    document.addEventListener("pointerdown", afuera);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("pointerdown", afuera);
      document.removeEventListener("keydown", esc);
    };
  }, [abierto]);
  return (
    <div className="desplegable" ref={caja}>
      <button className={`boton chico ${principal ? "principal" : ""} ${abierto ? "activo" : ""}`} onClick={() => setAbierto((v) => !v)} aria-expanded={abierto}>
        {etiqueta} ▾
      </button>
      {abierto && <div className="menu">{children(() => setAbierto(false))}</div>}
    </div>
  );
}
