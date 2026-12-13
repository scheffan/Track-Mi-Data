/**
 * Elegir a quién va la carta de borrado, antes de abrir Gmail.
 * Primero lo confiable (catálogo, base abierta, direcciones reales); las suposiciones quedan aparte
 * y nunca vienen marcadas: si no hay nada confiable, lo más seguro es buscar su política de privacidad.
 */
import { corta, enlacePoliticaPrivacidad, type Candidato } from "../modelo/poda";
import type { Entidad } from "../modelo/esquemas";

/** Repo donde se reciben sugerencias para el catálogo (sin datos personales: solo la empresa y su canal). */
const REPO = "https://github.com/scheffan/Track-Mi-Data";

export function enlaceSugerir(empresa: string, dominio: string, canal: string): string {
  const titulo = `Catálogo: canal de privacidad de ${empresa}`;
  const cuerpo = [
    `**Empresa:** ${empresa}`,
    `**Dominio:** ${dominio}`,
    `**Canal para ejercer derechos (mail, formulario, sucursal…):** ${canal || "(completar)"}`,
    `**Fuente (enlace a su política de privacidad):** (completar)`,
    `**¿Funcionó?** (llegó / rebotó / no respondió)`,
    "",
    "_No incluyas datos tuyos (nombre, DNI, mail personal)._",
  ].join("\n");
  return `${REPO}/issues/new?title=${encodeURIComponent(titulo)}&body=${encodeURIComponent(cuerpo)}`;
}

const TIPO_CANAL: Record<NonNullable<Entidad["canales"]>[number]["tipo"], string> = {
  mail: "✉ Mail",
  formulario: "🗒 Formulario",
  sucursal: "🏦 En persona",
  telefono: "☎ Teléfono",
  postal: "📮 Correo postal",
  app: "💬 Chat / app",
};

const ORIGEN: Record<Candidato["origen"], string> = {
  catalogo: "canal oficial, de su política de privacidad",
  base: "verificado en una base abierta de contactos de privacidad",
  base_sin_verificar: "base abierta de contactos (sin verificar)",
  remitente: "te escribe desde acá",
  habitual: "suposición: puede no existir",
};

export function ElegirDestinatario({ candidatos, valor, onCambio, dominio, formulario, onPorFormulario, entidad }: {
  /** La empresa en el catálogo, si está: canales oficiales y de dónde salen. */
  entidad?: Entidad;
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

      {entidad?.canales?.length ? (
        <div className="canales-oficiales">
          <p>
            <strong>Canal oficial</strong> según su política de privacidad
            {entidad.verificado_el && <> (revisada el {corta(entidad.verificado_el)}/{entidad.verificado_el.slice(0, 4)})</>}
            {entidad.fuente_url && <> · <a className="link" href={entidad.fuente_url} target="_blank" rel="noopener noreferrer">ver fuente ↗</a></>}
          </p>
          <ul>
            {entidad.canales.map((c) => (
              <li key={c.tipo + c.valor}>
                <span className="tipo-canal">{TIPO_CANAL[c.tipo]}</span> {c.valor}
                {c.nota && <small className="tenue"> · {c.nota}</small>}
              </li>
            ))}
          </ul>
          {!entidad.canales.some((c) => c.tipo === "mail") && (
            <>
              <p className="tenue pie">No acepta el pedido por mail: usá la carta como texto (copiala o imprimila) en ese canal y guardá la constancia.</p>
              {onPorFormulario && <button className="boton chico" onClick={onPorFormulario}>Ya lo pedí por ese canal</button>}
            </>
          )}
        </div>
      ) : null}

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
      <p className="tenue pie">
        ¿Encontraste el canal correcto, o este rebotó?{" "}
        <a className="link" href={enlaceSugerir(entidad?.nombre ?? dominio, dominio, otro ? valor : "")} target="_blank" rel="noopener noreferrer">
          Sugerilo al catálogo ↗
        </a>{" "}
        (abre un aviso en GitHub, sin datos tuyos)
      </p>
    </fieldset>
  );
}
