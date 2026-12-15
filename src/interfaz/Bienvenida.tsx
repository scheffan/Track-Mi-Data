/**
 * Primera pantalla: qué hace la app en tres pasos, para quien nunca la usó.
 * Aparece una sola vez (se recuerda en este navegador) y se reabre desde Ver ▾ → Cómo se usa.
 */
import { useEffect } from "react";
import { marcarBienvenidaVista as marcarVista } from "../modelo/bienvenida";

interface Props {
  gmailDisponible: boolean;
  onGmail: () => void;
  onArchivo: () => void;
  onEjemplo: () => void;
  onCerrar: () => void;
}

export function Bienvenida({ gmailDisponible, onGmail, onArchivo, onEjemplo, onCerrar }: Props) {
  const cerrarCon = (accion: () => void) => () => {
    marcarVista();
    accion();
    onCerrar();
  };
  useEffect(() => {
    const esc = (e: KeyboardEvent) => e.key === "Escape" && cerrarCon(() => undefined)();
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  });

  return (
    <div className="bienvenida-fondo" role="dialog" aria-modal="true" aria-labelledby="bienvenida-titulo">
      <div className="bienvenida">
        <h2 id="bienvenida-titulo">¿Quién tiene tus datos?</h2>
        <p>
          Cada vez que te registrás en algo, tus datos quedan en esa empresa. Esta app los encuentra a partir de tus mails y te
          ayuda a sacártelos de encima.
        </p>

        <ol className="pasos-bienvenida">
          <li>
            <b>Subí tus mails</b>
            <span className="tenue">Se leen solo remitente, asunto y fecha. Nunca el contenido.</span>
            <div className="botones">
              {gmailDisponible && (
                <button className="boton chico principal" onClick={cerrarCon(onGmail)}>Conectar Gmail</button>
              )}
              <button className={`boton chico ${gmailDisponible ? "" : "principal"}`} onClick={cerrarCon(onArchivo)}>
                Usar un archivo de mis mails
              </button>
            </div>
          </li>
          <li>
            <b>Mirá quién los tiene</b>
            <span className="tenue">
              Aparece un árbol: cada rama es una empresa y las hojas, los datos que tiene de vos. Las más urgentes, en rojo.
            </span>
            <div className="botones">
              <button className="boton chico" onClick={cerrarCon(onEjemplo)}>Ver un ejemplo primero</button>
            </div>
          </li>
          <li>
            <b>Desuscribite o pedí el borrado</b>
            <span className="tenue">
              Tocá una empresa: <em>Desuscribir</em> corta la publicidad; <em>Pedir borrado</em> te arma la carta y te dice a
              dónde mandarla. Después la app sigue si respondieron.
            </span>
          </li>
        </ol>

        <p className="tenue pie-bienvenida">🔒 Todo pasa en tu navegador. No hay servidor: nada de lo tuyo se sube a ningún lado.</p>
        <button className="link" onClick={cerrarCon(() => undefined)}>Ya sé usarla</button>
      </div>
    </div>
  );
}
