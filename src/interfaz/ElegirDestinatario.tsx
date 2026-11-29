/**
 * Elegir a quién va la carta de borrado, antes de abrir Gmail.
 * Primero lo confiable (catálogo, base abierta, direcciones reales); las suposiciones quedan aparte
 * y nunca vienen marcadas: si no hay nada confiable, lo más seguro es buscar su política de privacidad.
 */
import { enlacePoliticaPrivacidad, type Candidato } from "../modelo/poda";

const ORIGEN: Record<Candidato["origen"], string> = {
  catalogo: "verificado en nuestro catálogo",
  base: "verificado en una base abierta de contactos de privacidad",
  base_sin_verificar: "base abierta de contactos (sin verificar)",
  remitente: "te escribe desde acá",
  habitual: "suposición: puede no existir",
};

export function ElegirDestinatario({ candidatos, valor, onCambio, dominio, formulario, onPorFormulario }: {
  candidatos: Candidato[];
  valor: string;
  onCambio: (mail: string) => void;
  dominio: string;
  /** Si la empresa recibe los pedidos por formulario web (datenanfragen). */
  formulario?: string;
  /** Registrar el pedido hecho por formulario (sin mail). */
  onPorFormulario?: () => void;
}) {
  const confiables = candidatos.filter((c) => c.origen !== "habitual");
  const suposiciones = candidatos.filter((c) => c.origen === "habitual");
  const otro = valor !== "" && !candidatos.some((c) => c.mail === valor);
  const opcion = (c: Candidato) => (
    <label key={c.mail} className={`check ${c.origen}`}>
      <input type="radio" name="destinatario" checked={valor === c.mail} onChange={() => onCambio(c.mail)} />
      <span>{c.mail} <small className="tenue">· {ORIGEN[c.origen]}</small></span>
    </label>
  );
  return (
    <fieldset className="elegir-destinatario">
      <legend>¿A quién se la mandamos?</legend>

      {formulario && (
        <div className="por-formulario">
          <p>Esta empresa recibe los pedidos de datos personales por <strong>formulario web</strong>.</p>
          <div className="acciones-poda">
            <a className="boton chico" href={formulario} target="_blank" rel="noopener noreferrer">Abrir su formulario ↗</a>
            {onPorFormulario && <button className="boton chico" onClick={onPorFormulario}>Ya lo pedí por el formulario</button>}
          </div>
          {confiables.length > 0 && <p className="tenue pie">O mandá la carta por mail:</p>}
        </div>
      )}

      {confiables.map(opcion)}
      {confiables.length === 0 && !formulario && (
        <p className="advertencia">
          No tenemos un mail de privacidad confiable para esta empresa.{" "}
          {dominio && <a className="link" href={enlacePoliticaPrivacidad(dominio)} target="_blank" rel="noopener noreferrer">Buscalo en su política de privacidad ↗</a>}
        </p>
      )}

      <label className="check">
        <input type="radio" name="destinatario" checked={otro || (valor === "" && confiables.length === 0)} onChange={() => onCambio("")} />
        <span>Otra dirección (la que encontraste):</span>
      </label>
      {(otro || valor === "") && (
        <input className="buscador" type="email" value={valor} onChange={(e) => onCambio(e.target.value.trim())} placeholder="privacidad@empresa.com" />
      )}

      {suposiciones.length > 0 && (
        <details className="suposiciones">
          <summary>Probar suerte con direcciones habituales (pueden no existir)</summary>
          {suposiciones.map(opcion)}
          <p className="tenue pie">Si rebota, en tu próximo escaneo lo detectamos y te pedimos otra.</p>
        </details>
      )}

      {confiables.length > 0 && dominio && (
        <p className="tenue pie">
          ¿Dudás? <a className="link" href={enlacePoliticaPrivacidad(dominio)} target="_blank" rel="noopener noreferrer">Revisá su política de privacidad ↗</a>
        </p>
      )}
    </fieldset>
  );
}
