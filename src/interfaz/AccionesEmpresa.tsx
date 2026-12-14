import { AvisoPlantilla } from "./AvisoPlantilla";
/**
 * Acciones directas sobre UNA empresa, desde su panel, sin pasar por la lista de poda:
 * [Desuscribir] y [Pedir borrado]. Si te desuscribís, la rama pasa al árbol seco igual.
 */
import { useState } from "react";
import type { Nodo } from "../modelo/arbol";
import type { Entidad, Plantilla } from "../modelo/esquemas";
import { destinatarioPropuesto, enlaceBorrador, enlaceGmailRedactar, parsearMailto, QUE_PASA, type Candidato, type EstadoBorrado, type PlanBaja } from "../modelo/poda";
import { ElegirDestinatario } from "./ElegirDestinatario";
import { NOMBRE_DIFICULTAD, type BorrarCuenta } from "../modelo/fuentes";
import type { CartaGenerada } from "../modelo/plantillas";
import { enviarBajaUnClic } from "../conexiones/baja";
import { botonBaja, botonBorrado } from "./botones";

export interface PropsAcciones {
  nodo: Nodo;
  plan: PlanBaja;
  borrado: EstadoBorrado;
  carta: () => { plantilla: Plantilla; carta: CartaGenerada } | null;
  /** A quién mandar la carta, del más confiable al menos. */
  candidatos: Candidato[];
  dominio: string;
  /** La empresa en el catálogo (canales oficiales y fuente). */
  entidad?: Entidad;
  /** Formulario web de privacidad (base abierta), si la empresa usa uno. */
  formulario?: string;
  /** Cómo borrar la cuenta desde su sitio (JustDeleteMe), si se conoce. */
  borrarCuenta?: BorrarCuenta | null;
  retencion: string | null;
  esDemo: boolean;
  cuenta: string;
  nombre: string;
  onNombre: (n: string) => void;
  onBajaRegistrada: (entidadId: string) => void;
  onReclamoRegistrado: (entidadId: string, plantilla: Plantilla) => void;
}

type Paso = null | "sin_baja" | "baja_enviando" | "baja_manual" | "baja_abierta" | "baja_lista" | "nombre" | "carta" | "carta_lista" | "error";

export function AccionesEmpresa(p: PropsAcciones) {
  const [paso, setPaso] = useState<Paso>(null);
  const [nombre, setNombre] = useState(p.nombre);
  const [copiado, setCopiado] = useState(false);
  const [para, setPara] = useState(destinatarioPropuesto(p.candidatos));
  const id = p.nodo.entidad_id ?? p.nodo.id;
  const baja = botonBaja(p.nodo, p.plan);
  const borrado = botonBorrado(p.borrado, p.retencion);

  const desuscribir = async () => {
    if (p.plan.metodo !== "un_clic") return setPaso("baja_manual");
    setPaso("baja_enviando");
    try {
      if (!p.esDemo && p.plan.destino) await enviarBajaUnClic(p.plan.destino);
      else await new Promise((r) => setTimeout(r, 250));
      p.onBajaRegistrada(id);
      setPaso("baja_lista");
    } catch {
      setPaso("error");
    }
  };

  const pedirBorrado = () => setPaso(p.nombre.trim() ? "carta" : "nombre");
  // Mientras hay un paso abierto (página, carta, nombre) no se arranca otro; los mensajes finales no bloquean.
  // Solo se bloquea mientras se envía una baja automática; el resto de los pasos se puede cerrar o reabrir.
  const ocupado = paso === "baja_enviando";

  return (
    <div className="acciones-empresa">
      <div className="fila-botones">
        <button
          className={`boton mini-boton ${baja.aviso ? "aviso" : ""} ${!baja.habilitado && p.plan.metodo === "ninguno" ? "explica" : ""}`}
          disabled={(!baja.habilitado && p.plan.metodo !== "ninguno") || ocupado}
          title={baja.detalle ?? QUE_PASA[p.plan.metodo].largo}
          onClick={() =>
            !baja.habilitado
              ? setPaso(paso === "sin_baja" ? null : "sin_baja")
              : paso === "baja_manual" || paso === "baja_abierta"
                ? setPaso(null)
                : desuscribir()
          }
        >
          {baja.texto}
        </button>
        <button className={`boton mini-boton ${borrado.aviso ? "aviso" : ""}`} disabled={!borrado.habilitado || ocupado} title={borrado.detalle ?? "Te armamos la carta legal y la enviás desde tu Gmail."} onClick={pedirBorrado}>
          {borrado.texto}
        </button>
      </div>
      <p className="tenue que-pasa">
        <span className={`chip-metodo ${p.plan.metodo}`}>{QUE_PASA[p.plan.metodo].corto}</span> {baja.habilitado ? QUE_PASA[p.plan.metodo].largo : baja.detalle}
      </p>

      {p.borrarCuenta && paso === null && (
        <div className="borrar-cuenta">
          <p>
            <strong>Borrar la cuenta en su sitio</strong> <span className={`dificultad ${p.borrarCuenta.dificultad}`}>{NOMBRE_DIFICULTAD[p.borrarCuenta.dificultad]}</span>
          </p>
          {p.borrarCuenta.notas && <p className="tenue">{p.borrarCuenta.notas} <small>(en inglés, de JustDeleteMe)</small></p>}
          {p.borrarCuenta.url && p.borrarCuenta.dificultad !== "i" && (
            <a className="link" href={p.borrarCuenta.url} target="_blank" rel="noopener noreferrer">Ir a la página para borrar la cuenta ↗</a>
          )}
          <p className="tenue pie">Para <strong>{p.borrarCuenta.nombre}</strong>, según JustDeleteMe. Si no es esta empresa, avisanos. Cerrar la cuenta no siempre borra todo: para tener constancia, pedí también el borrado.</p>
        </div>
      )}

      {paso === "sin_baja" && (
        <div className="tarjeta-paso">
          <p><strong>No hay de qué desuscribirse.</strong> Sus mails no traen el enlace de baja: suelen ser mails de cuenta (verificación, seguridad, compras), no publicidad.</p>
          <p className="tenue">Si querés que dejen de tener tus datos, lo que corresponde es <strong>Pedir borrado</strong> (o cerrar la cuenta desde su sitio). Si igual te mandan publicidad, buscá el enlace "darse de baja" al pie de uno de sus mails.</p>
          <div className="acciones-poda">
            <button className="boton chico principal" onClick={pedirBorrado} disabled={!borrado.habilitado}>Pedir borrado</button>
            <button className="boton chico" onClick={() => setPaso(null)}>Entendido</button>
          </div>
        </div>
      )}
      {paso === "baja_enviando" && <p className="tenue">Pidiendo la baja…</p>}
      {paso === "baja_lista" && (
        <p className="exito">✓ Baja pedida. La rama pasa al árbol seco; en tu próximo escaneo después de 48 h verificamos que no te escriban más.</p>
      )}
      {paso === "error" && <p className="advertencia">No se pudo enviar la baja. Probá desde un mail suyo.</p>}

      {(paso === "baja_manual" || paso === "baja_abierta") && (() => {
        const mail = p.plan.metodo === "mail" && p.plan.destino ? parsearMailto(p.plan.destino) : null;
        const enlace =
          p.esDemo || !p.plan.destino
            ? null
            : p.plan.metodo === "enlace"
              ? p.plan.destino
              : mail
                ? enlaceGmailRedactar({ para: mail.para, asunto: mail.asunto || "Unsubscribe", cuerpo: mail.cuerpo || "Por favor, dejen de enviarme correos a esta dirección. / Please unsubscribe me.", cuenta: p.cuenta })
                : null;
        return (
          <div className="tarjeta-paso">
            <ol className="pasos-guia">
              <li className={paso === "baja_abierta" ? "hecho" : ""}>
                {p.plan.metodo === "enlace" ? "Abrí su página de baja y confirmá ahí." : "Abrí el mail de baja en Gmail y envialo."}
              </li>
              <li className={paso === "baja_abierta" ? "ahora" : ""}>Volvé y tocá <strong>Listo</strong>: recién ahí la empresa pasa al árbol seco.</li>
            </ol>
            {mail && (
              <p className="tenue pie">
                Va a <strong>{mail.para}</strong>: es la dirección que la propia empresa indica para bajas, aunque se llame "noreply". La procesa una máquina.
              </p>
            )}
            {enlace && (
              <a className="boton chico" href={enlace} target="_blank" rel="noopener noreferrer" onClick={() => setPaso("baja_abierta")}>
                {p.plan.metodo === "enlace" ? "Abrir página de baja ↗" : "Abrir mail de baja en Gmail ↗"}
              </a>
            )}
            <div className="acciones-poda">
              <button className="boton chico principal" onClick={() => { p.onBajaRegistrada(id); setPaso("baja_lista"); }}>
                {p.plan.metodo === "enlace" ? "Listo, confirmé la baja" : "Listo, lo envié"}
              </button>
              <button className="boton chico" onClick={() => setPaso(null)}>Cancelar</button>
            </div>
          </div>
        );
      })()}

      {paso === "nombre" && (
        <div className="tarjeta-paso">
          <p>Para la carta necesitamos tu nombre y apellido. Queda guardado solo en este navegador.</p>
          <input className="buscador" value={nombre} onChange={(e) => setNombre(e.target.value)} placeholder="Nombre Apellido" autoFocus />
          <div className="acciones-poda">
            <button className="boton chico principal" disabled={!nombre.trim()} onClick={() => { p.onNombre(nombre.trim()); setPaso("carta"); }}>Seguir</button>
            <button className="boton chico" onClick={() => setPaso(null)}>Cancelar</button>
          </div>
        </div>
      )}

      {paso === "carta" && (() => {
        const armada = p.carta();
        if (!armada) {
          return (
            <div className="tarjeta-paso">
              <p className="advertencia">No hay plantilla de carta para esta empresa.</p>
              <button className="boton chico" onClick={() => setPaso(null)}>Cerrar</button>
            </div>
          );
        }
        return (
          <div className="tarjeta-paso">
            <p className="tenue">{armada.plantilla.referencias_legales[0]} · plazo: {armada.plantilla.plazo_respuesta_dias} días {armada.plantilla.tipo_plazo}</p>
            <pre className="carta">{armada.carta.cuerpo}</pre>
            <AvisoPlantilla ley={armada.plantilla.jurisdiccion === "UE_GDPR" ? "el RGPD europeo" : "la Ley 25.326"} />
            <ElegirDestinatario
              candidatos={p.candidatos}
              valor={para}
              onCambio={setPara}
              dominio={p.dominio}
              formulario={p.formulario}
              entidad={p.entidad}
              onPorFormulario={() => { p.onReclamoRegistrado(id, armada.plantilla); setPaso("carta_lista"); }}
            />
            <div className="acciones-poda">
              <a className="boton chico principal" href={enlaceGmailRedactar({ para: para || null, asunto: armada.carta.asunto, cuerpo: armada.carta.cuerpo, cuenta: p.cuenta })} target="_blank" rel="noopener noreferrer">
                Abrir borrador en Gmail ↗
              </a>
              <button className="boton chico" onClick={() => navigator.clipboard?.writeText(`${armada.carta.asunto}\n\n${armada.carta.cuerpo}`).then(() => setCopiado(true)).catch(() => setCopiado(false))}>
                {copiado ? "¡Copiada!" : "Copiar carta"}
              </button>
              <a className="link" href={enlaceBorrador(para || null, armada.carta.asunto, armada.carta.cuerpo)}>otro programa</a>
            </div>
            <div className="acciones-poda">
              <button className="boton chico principal" onClick={() => { p.onReclamoRegistrado(id, armada.plantilla); setPaso("carta_lista"); }}>Ya la envié</button>
              <button className="boton chico" onClick={() => setPaso(null)}>Cancelar</button>
            </div>
            <p className="tenue pie">Borrador legal pendiente de revisión por un abogado.</p>
          </div>
        );
      })()}
      {paso === "carta_lista" && (
        <p className="exito">✓ Pedido de borrado registrado. Tienen el plazo legal para responder; si contestan, lo vemos en tu próximo escaneo.</p>
      )}
    </div>
  );
}
