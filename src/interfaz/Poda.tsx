/**
 * Lista de poda: las empresas que vas sumando (Ctrl+clic, casillas o botón +) y qué hacer con ellas.
 *
 * Dos modos bien separados:
 *  - Desuscribir: cortar los mails. Las bajas de un clic corren solas (de a una, en segundo plano);
 *    las que necesitan abrir una página o mandar un mail se hacen DE A UNA, con tu confirmación.
 *  - Limpieza de datos: pedir el borrado con la carta legal, también de a una.
 */
import { useRef, useState } from "react";
import type { Nodo } from "../modelo/arbol";
import type { Plantilla } from "../modelo/esquemas";
import {
  enlaceBorrador,
  enlaceGmailRedactar,
  parsearMailto,
  resumirPlan,
  type MetodoBaja,
  type ModoPoda,
  type PlanBaja,
} from "../modelo/poda";
import type { CartaGenerada } from "../modelo/plantillas";
import { enviarBajaUnClic } from "../conexiones/baja";

interface Props {
  modo: ModoPoda;
  onModo: (m: ModoPoda) => void;
  bolsa: string[];
  nodoDe: (id: string) => Nodo | undefined;
  planDe: (entidadId: string) => PlanBaja;
  cartaDe: (entidadId: string) => { plantilla: Plantilla; carta: CartaGenerada } | null;
  destinatarioDe: (entidadId: string) => string | null;
  /** Si la ley obliga a la empresa a guardar los datos, el motivo (no corresponde pedir el borrado). */
  retencionDe: (entidadId: string) => string | null;
  esDemo: boolean;
  /** Tu cuenta de Gmail, para abrir la ventana de redactar en la cuenta correcta. */
  cuenta: string;
  nombre: string;
  onNombre: (n: string) => void;
  onQuitar: (id: string) => void;
  onVaciar: () => void;
  onBajaRegistrada: (entidadId: string) => void;
  onReclamoRegistrado: (entidadId: string, plantilla: Plantilla) => void;
  onSeleccionar: (id: string) => void;
  onMinimizar: () => void;
}

const NOMBRE_METODO: Record<MetodoBaja, string> = {
  un_clic: "Baja de un clic (automática)",
  enlace: "Abren la página de baja (de a una)",
  mail: "Por mail (de a una)",
  ninguno: "Sin baja en los encabezados",
};

type Fase =
  | { tipo: "lista" }
  | { tipo: "automatica"; hechas: number; total: number }
  | { tipo: "una_por_una"; cola: PlanBaja[]; indice: number }
  | { tipo: "cartas"; cola: string[]; indice: number }
  | { tipo: "fin"; mensaje: string };

export function Poda(p: Props) {
  const [fase, setFase] = useState<Fase>({ tipo: "lista" });
  const [copiado, setCopiado] = useState(false);
  const [resultado, setResultado] = useState({ hechas: 0, salteadas: 0 });
  const cancelar = useRef(false);

  const planes = p.bolsa.map(p.planDe);
  const resumen = resumirPlan(planes);
  const etiqueta = (id: string) => p.nodoDe(id)?.etiqueta ?? id;

  const empezarBajas = async () => {
    cancelar.current = false;
    let hechas = 0;
    const automaticas = resumen.un_clic;
    setFase({ tipo: "automatica", hechas: 0, total: automaticas.length });
    for (const plan of automaticas) {
      if (cancelar.current) break;
      try {
        if (!p.esDemo && plan.destino) await enviarBajaUnClic(plan.destino);
        else await new Promise((r) => setTimeout(r, 250)); // en la demo se simula
        p.onBajaRegistrada(plan.entidadId);
        hechas++;
      } catch {
        // si falla una, sigue con la siguiente
      }
      setFase({ tipo: "automatica", hechas, total: automaticas.length });
    }
    setResultado({ hechas, salteadas: 0 });
    const cola = [...resumen.enlace, ...resumen.mail];
    if (cola.length && !cancelar.current) setFase({ tipo: "una_por_una", cola, indice: 0 });
    else terminar(hechas, 0);
  };

  const terminar = (hechas: number, salteadas: number) => {
    const pendientes = resumen.ninguno.length;
    setFase({
      tipo: "fin",
      mensaje:
        p.modo === "desuscribir"
          ? `Listo: ${hechas} bajas pedidas${salteadas ? `, ${salteadas} salteadas` : ""}.${pendientes ? ` ${pendientes} no ofrecen baja en los encabezados: probá desde un mail suyo o pasalas a Limpieza de datos.` : ""} En el próximo escaneo verificamos cuáles dejaron de escribirte (tienen 48 horas).`
          : `Listo: ${hechas} pedidos de borrado registrados${salteadas ? `, ${salteadas} salteados` : ""}. La ley les da 5 días hábiles para responder; si no, el árbol te avisa.`,
    });
  };

  const avanzar = (hecho: boolean) => {
    if (fase.tipo !== "una_por_una" && fase.tipo !== "cartas") return;
    const r = { hechas: resultado.hechas + (hecho ? 1 : 0), salteadas: resultado.salteadas + (hecho ? 0 : 1) };
    setResultado(r);
    setCopiado(false);
    const siguiente = fase.indice + 1;
    if (siguiente >= fase.cola.length) terminar(r.hechas, r.salteadas);
    else setFase({ ...fase, indice: siguiente } as Fase);
  };

  const volver = () => {
    setFase({ tipo: "lista" });
    setResultado({ hechas: 0, salteadas: 0 });
  };

  return (
    <aside className="poda" aria-label="Lista de poda">
      <button className="cerrar" onClick={p.onMinimizar} aria-label="Minimizar lista de poda" title="Minimizar">–</button>
      <h2>✂ Lista de poda · {p.bolsa.length}</h2>

      <div className="selector-modo modo-poda" role="group" aria-label="Qué querés hacer">
        <button className={p.modo === "desuscribir" ? "activo" : ""} onClick={() => p.onModo("desuscribir")} disabled={fase.tipo !== "lista" && fase.tipo !== "fin"}>
          Desuscribir
        </button>
        <button className={p.modo === "limpieza" ? "activo" : ""} onClick={() => p.onModo("limpieza")} disabled={fase.tipo !== "lista" && fase.tipo !== "fin"}>
          Limpieza de datos
        </button>
      </div>
      <p className="tenue explicacion">
        {p.modo === "desuscribir"
          ? "Corta los mails. Ojo: la empresa sigue teniendo tus datos."
          : "Pide a cada empresa que borre tus datos, con la carta de la ley de datos personales."}
      </p>

      {p.bolsa.length === 0 && (
        <p className="tenue">
          Vacía. Sumá empresas con <strong>Ctrl+clic</strong> en el árbol o en la lista, con las casillas, o con el botón <strong>+</strong> del panel de una rama gruesa.
        </p>
      )}

      {fase.tipo === "lista" && p.bolsa.length > 0 && (
        <>
          {p.modo === "desuscribir" ? (
            <div className="resumen-metodos">
              {(Object.keys(resumen) as MetodoBaja[]).map((m) =>
                resumen[m].length ? (
                  <details key={m} open={m !== "ninguno"}>
                    <summary>
                      <strong>{resumen[m].length}</strong> · {NOMBRE_METODO[m]}
                    </summary>
                    <ul>
                      {resumen[m].map((plan) => (
                        <li key={plan.entidadId}>
                          <button className="link" onClick={() => p.onSeleccionar(plan.entidadId)}>{etiqueta(plan.entidadId)}</button>
                          <button className="mini" onClick={() => p.onQuitar(plan.entidadId)} aria-label={`Quitar ${etiqueta(plan.entidadId)}`}>×</button>
                        </li>
                      ))}
                    </ul>
                  </details>
                ) : null,
              )}
            </div>
          ) : (
            <>
              <label className="campo">
                Tu nombre y apellido (va en la carta)
                <input className="buscador" value={p.nombre} onChange={(e) => p.onNombre(e.target.value)} placeholder="Nombre Apellido" />
              </label>
              <ul className="lista-links">
                {p.bolsa.map((id) => (
                  <li key={id}>
                    <button className="link" onClick={() => p.onSeleccionar(id)}>{etiqueta(id)}</button>
                    <button className="mini" onClick={() => p.onQuitar(id)} aria-label={`Quitar ${etiqueta(id)}`}>×</button>
                  </li>
                ))}
              </ul>
            </>
          )}

          <div className="acciones-poda">
            {p.modo === "desuscribir" ? (
              <button className="boton" onClick={empezarBajas} disabled={resumen.un_clic.length + resumen.enlace.length + resumen.mail.length === 0}>
                Empezar bajas
              </button>
            ) : (
              <button className="boton" onClick={() => setFase({ tipo: "cartas", cola: [...p.bolsa], indice: 0 })} disabled={!p.nombre.trim()}>
                Preparar cartas (de a una)
              </button>
            )}
            <button className="boton chico" onClick={p.onVaciar}>Vaciar lista</button>
          </div>
          {p.esDemo && <p className="tenue">En la demo las bajas se simulan: no se envía nada.</p>}
        </>
      )}

      {fase.tipo === "automatica" && (
        <div className="progreso-poda">
          <p>Bajas de un clic: {fase.hechas} de {fase.total}</p>
          <div className="barra"><i style={{ width: `${(fase.hechas / Math.max(1, fase.total)) * 100}%` }} /></div>
          <p className="tenue">Se envían de a una, en segundo plano.</p>
          <button className="boton chico" onClick={() => (cancelar.current = true)}>Detener</button>
        </div>
      )}

      {fase.tipo === "una_por_una" && (() => {
        const plan = fase.cola[fase.indice];
        return (
          <div className="tarjeta-paso">
            <p className="tenue">Baja {fase.indice + 1} de {fase.cola.length} · de a una, para no abrir cientos de pestañas</p>
            <h3 className="nombre-paso">{etiqueta(plan.entidadId)}</h3>
            {plan.metodo === "enlace" ? (
              <p>Abrí su página de baja, confirmá ahí y volvé.</p>
            ) : (
              <p>Se abre la ventana de redactar de Gmail con el mail de baja listo. Envialo y volvé.</p>
            )}
            {!p.esDemo && plan.destino && plan.metodo === "enlace" && (
              <a className="boton" href={plan.destino} target="_blank" rel="noopener noreferrer">
                Abrir página de baja
              </a>
            )}
            {!p.esDemo && plan.destino && plan.metodo === "mail" && (() => {
              const m = parsearMailto(plan.destino);
              const asunto = m.asunto || "Unsubscribe";
              const cuerpo = m.cuerpo || "Por favor, dejen de enviarme correos a esta dirección. / Please unsubscribe me.";
              return (
                <>
                  <a className="boton" href={enlaceGmailRedactar({ para: m.para, asunto, cuerpo, cuenta: p.cuenta })} target="_blank" rel="noopener noreferrer">
                    Abrir mail de baja en Gmail
                  </a>
                  <p className="tenue pie">
                    Para: {m.para} · <a className="link" href={enlaceBorrador(m.para, asunto, cuerpo)}>usar otro programa de correo</a>
                  </p>
                </>
              );
            })()}
            <div className="acciones-poda">
              <button className="boton chico principal" onClick={() => { p.onBajaRegistrada(plan.entidadId); avanzar(true); }}>
                Listo, me di de baja
              </button>
              <button className="boton chico" onClick={() => avanzar(false)}>Saltear</button>
            </div>
          </div>
        );
      })()}

      {fase.tipo === "cartas" && (() => {
        const id = fase.cola[fase.indice];
        const armada = p.cartaDe(id);
        const destinatario = p.destinatarioDe(id);
        const retencion = p.retencionDe(id);
        if (retencion) {
          return (
            <div className="tarjeta-paso">
              <p className="tenue">Carta {fase.indice + 1} de {fase.cola.length}</p>
              <h3 className="nombre-paso">{etiqueta(id)}</h3>
              <p className="advertencia">No corresponde pedir el borrado: {retencion}. Sí podés pedir acceso o corrección de tus datos.</p>
              <button className="boton chico" onClick={() => avanzar(false)}>Saltear</button>
            </div>
          );
        }
        return (
          <div className="tarjeta-paso">
            <p className="tenue">Carta {fase.indice + 1} de {fase.cola.length}</p>
            <h3 className="nombre-paso">{etiqueta(id)}</h3>
            {armada ? (
              <>
                <p className="tenue">{armada.plantilla.referencias_legales[0]} · plazo: {armada.plantilla.plazo_respuesta_dias} días {armada.plantilla.tipo_plazo}</p>
                <pre className="carta">{armada.carta.cuerpo}</pre>
                {!destinatario && <p className="advertencia">No tenemos el mail de privacidad de esta empresa: buscalo en su política de privacidad (suele ser privacidad@ o privacy@).</p>}
                <div className="acciones-poda">
                  <button
                    className="boton chico"
                    onClick={() => navigator.clipboard?.writeText(`${armada.carta.asunto}\n\n${armada.carta.cuerpo}`).then(() => setCopiado(true)).catch(() => setCopiado(false))}
                  >
                    {copiado ? "¡Copiada!" : "Copiar carta"}
                  </button>
                  <a
                    className="boton chico"
                    href={enlaceGmailRedactar({ para: destinatario, asunto: armada.carta.asunto, cuerpo: armada.carta.cuerpo, cuenta: p.cuenta })}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    Abrir borrador en Gmail
                  </a>
                  <a className="link" href={enlaceBorrador(destinatario, armada.carta.asunto, armada.carta.cuerpo)}>otro programa</a>
                </div>
                <div className="acciones-poda">
                  <button className="boton chico principal" onClick={() => { p.onReclamoRegistrado(id, armada.plantilla); avanzar(true); }}>
                    Ya la envié · siguiente
                  </button>
                  <button className="boton chico" onClick={() => avanzar(false)}>Saltear</button>
                </div>
                <p className="tenue pie">Borrador legal pendiente de revisión por un abogado.</p>
              </>
            ) : (
              <button className="boton chico" onClick={() => avanzar(false)}>No hay plantilla para esta empresa · saltear</button>
            )}
          </div>
        );
      })()}

      {fase.tipo === "fin" && (
        <div className="tarjeta-paso">
          <p>{fase.mensaje}</p>
          <div className="acciones-poda">
            <button className="boton chico" onClick={() => { p.onVaciar(); volver(); }}>Vaciar lista</button>
            <button className="boton chico" onClick={volver}>Volver a la lista</button>
          </div>
        </div>
      )}
    </aside>
  );
}
