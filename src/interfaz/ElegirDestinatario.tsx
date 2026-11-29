/** Elegir a quién va la carta de borrado, antes de abrir Gmail. */
import { enlacePoliticaPrivacidad, type Candidato } from "../modelo/poda";

const ORIGEN: Record<Candidato["origen"], string> = {
  catalogo: "mail de privacidad conocido",
  remitente: "te escribe desde acá",
  habitual: "dirección habitual (puede no existir)",
};

export function ElegirDestinatario({ candidatos, valor, onCambio, dominio }: {
  candidatos: Candidato[];
  valor: string;
  onCambio: (mail: string) => void;
  dominio: string;
}) {
  const otro = !candidatos.some((c) => c.mail === valor);
  return (
    <fieldset className="elegir-destinatario">
      <legend>¿A quién se la mandamos?</legend>
      {candidatos.map((c) => (
        <label key={c.mail} className="check">
          <input type="radio" name="destinatario" checked={valor === c.mail} onChange={() => onCambio(c.mail)} />
          <span>{c.mail} <small className="tenue">· {ORIGEN[c.origen]}</small></span>
        </label>
      ))}
      <label className="check">
        <input type="radio" name="destinatario" checked={otro} onChange={() => onCambio("")} />
        <span>Otra dirección:</span>
      </label>
      {otro && <input className="buscador" type="email" value={valor} onChange={(e) => onCambio(e.target.value.trim())} placeholder="privacidad@empresa.com" />}
      <p className="tenue pie">
        {candidatos[0]?.origen === "catalogo"
          ? "El primero está verificado en nuestro catálogo."
          : "No tenemos su mail de privacidad verificado. Si rebota, probá otra opción."}{" "}
        {dominio && <a className="link" href={enlacePoliticaPrivacidad(dominio)} target="_blank" rel="noopener noreferrer">Buscar su política de privacidad ↗</a>}
      </p>
    </fieldset>
  );
}
