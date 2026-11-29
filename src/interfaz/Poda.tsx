/**
 * Lista de poda: las empresas que vas sumando (Ctrl+clic, casillas o botón +) y qué hacer con cada una.
 *
 * Cada empresa tiene dos botones bien separados:
 *  - Desuscribir: corta los mails (la empresa sigue teniendo tus datos).
 *  - Pedir borrado: carta legal para que eliminen tus datos.
 * Lo que ya se hizo queda en gris con la fecha; si la empresa no cumple, el botón vuelve como "de nuevo".
 *
 * Las bajas de un clic corren solas, de a una, en segundo plano. Las que necesitan abrir una página o
 * mandar un mail se hacen DE A UNA con tu confirmación: nunca se abren cientos de pestañas.
 */
import { useRef, useState } from "react";
import type { Nodo } from "../modelo/arbol";
import type { Plantilla } from "../modelo/esquemas";
import {
  corta,
  enlaceBorrador,
  enlaceGmailRedactar,
  parsearMailto,
  QUE_PASA,
  resumirPlan,
  type EstadoBorrado,
  type ModoPoda,
  type PlanBaja,
} from "../modelo/poda";
import type { CartaGenerada } from "../modelo/plantillas";
import { enviarBajaUnClic } from "../conexiones/baja";

interface Props {
  bolsa: string[];
  nodoDe: (id: string) => Nodo | undefined;
  planDe: (entidadId: string) => PlanBaja;
  borradoDe: (entidadId: string) => EstadoBorrado;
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

type ResultadoItem = { id: string; resultado: "hecha" | "salteada" | "error" };

type Fase =
  | { tipo: "lista" }
  | { tipo: "automatica"; hechas: number; total: number }
  | { tipo: "una_por_una"; cola: PlanBaja[]; indice: number }
  | { tipo: "nombre"; cola: string[] }
  | { tipo: "cartas"; cola: string[]; indice: number }
  | { tipo: "fin"; modo: ModoPoda; items: ResultadoItem[] };

/** Cómo se ve el botón de cada acción según lo que ya se hizo. */
interface EstadoBoton {
  texto: string;
  habilitado: boolean;
  detalle: string | null;
  aviso?: boolean;
}

function botonBaja(nodo: Nodo | undefined, plan: PlanBaja): EstadoBoton {
  const b = nodo?.baja ?? { tipo: "ninguna" as const };
  switch (b.tipo) {
    case "esperando":
      return { texto: `✓ Baja ${corta(b.fecha)}`, habilitado: false, detalle: `Esperando: tienen hasta el ${corta(b.vence)} para cumplir. Se verifica en tu próximo escaneo.` };
    case "verificada":
      return { texto: "✓ Desuscripta", habilitado: false, detalle: b.detalle };
    case "sigue_escribiendo":
    case "resuscripcion":
      return plan.metodo === "ninguno"
        ? { texto: "Sin baja", habilitado: false, detalle: b.detalle, aviso: true }
        : { texto: "Desuscribir de nuevo", habilitado: true, detalle: b.detalle, aviso: true };
    case "ninguna":
      return plan.metodo === "ninguno"
        ? { texto: "Sin baja", habilitado: false, detalle: QUE_PASA.ninguno.largo }
        : { texto: "Desuscribir", habilitado: true, detalle: null };
  }
}

function botonBorrado(e: EstadoBorrado, retencion: string | null): EstadoBoton {
  if (retencion) return { texto: "No se puede", habilitado: false, detalle: `La ley obliga a guardarlos: ${retencion}` };
  switch (e.tipo) {
    case "enviado":
      return { texto: `✓ Carta ${corta(e.fecha)}`, habilitado: false, detalle: e.vence ? `Tienen hasta el ${corta(e.vence)} para responder.` : "Pedido enviado." };
    case "confirmado":
      return { texto: "✓ Borrado", habilitado: false, detalle: "La empresa confirmó que borró tus datos." };
    case "respondio":
      return { texto: `✉ Respondió ${corta(e.cuando)}`, habilitado: false, detalle: `${e.posible ? "Posible respuesta" : "Respondió"} el ${corta(e.cuando)}: abrí la empresa para ver qué dijo.`, aviso: true };
    case "vencido":
      return { texto: "Reclamar de nuevo", habilitado: true, detalle: `No respondió la carta del ${corta(e.fecha)} a tiempo.`, aviso: true };
    case "rechazado":
      return { texto: "Reclamar de nuevo", habilitado: true, detalle: "La empresa rechazó el pedido.", aviso: true };
    case "ninguno":
      return { texto: "Pedir borrado", habilitado: true, detalle: null };
  }
}

const plural = (n: number, uno: string, varios: string) => `${n} ${n === 1 ? uno : varios}`;

export function Poda(p: Props) {
  const [fase, setFase] = useState<Fase>({ tipo: "lista" });
  const [copiado, setCopiado] = useState(false);
  const [nombreTemporal, setNombreTemporal] = useState(p.nombre);
  const items = useRef<ResultadoItem[]>([]);
  const cancelar = useRef(false);

  const etiqueta = (id: string) => p.nodoDe(id)?.etiqueta ?? id;
  const filas = p.bolsa.map((id) => {
    const plan = p.planDe(id);
    return {
      id,
      plan,
      baja: botonBaja(p.nodoDe(id), plan),
      borrado: botonBorrado(p.borradoDe(id), p.retencionDe(id)),
    };
  });
  const paraBaja = filas.filter((f) => f.baja.habilitado);
  const paraBorrado = filas.filter((f) => f.borrado.habilitado);
  const hechas = filas.filter((f) => !f.baja.habilitado && !f.borrado.habilitado);
  const resumen = resumirPlan(paraBaja.map((f) => f.plan));

  // ---------- Desuscribir ----------
  const desuscribir = async (planes: PlanBaja[]) => {
    cancelar.current = false;
    items.current = [];
    const r = resumirPlan(planes);
    const automaticas = r.un_clic;
    let listas = 0;
    if (automaticas.length) setFase({ tipo: "automatica", hechas: 0, total: automaticas.length });
    for (const plan of automaticas) {
      if (cancelar.current) break;
      try {
        if (!p.esDemo && plan.destino) await enviarBajaUnClic(plan.destino);
        else await new Promise((res) => setTimeout(res, 250)); // en la demo se simula
        p.onBajaRegistrada(plan.entidadId);
        items.current.push({ id: plan.entidadId, resultado: "hecha" });
      } catch {
        items.current.push({ id: plan.entidadId, resultado: "error" }); // si falla una, sigue con la siguiente
      }
      setFase({ tipo: "automatica", hechas: ++listas, total: automaticas.length });
    }
    const cola = [...r.enlace, ...r.mail];
    if (cola.length && !cancelar.current) setFase({ tipo: "una_por_una", cola, indice: 0 });
    else setFase({ tipo: "fin", modo: "desuscribir", items: [...items.current] });
  };

  // ---------- Pedir borrado ----------
  const pedirBorrado = (ids: string[]) => {
    items.current = [];
    setCopiado(false);
    if (!p.nombre.trim()) setFase({ tipo: "nombre", cola: ids });
    else setFase({ tipo: "cartas", cola: ids, indice: 0 });
  };

  const avanzar = (hecho: boolean) => {
    if (fase.tipo !== "una_por_una" && fase.tipo !== "cartas") return;
    const actual = fase.tipo === "una_por_una" ? fase.cola[fase.indice].entidadId : fase.cola[fase.indice];
    items.current.push({ id: actual, resultado: hecho ? "hecha" : "salteada" });
    setCopiado(false);
    const siguiente = fase.indice + 1;
    if (siguiente >= fase.cola.length) setFase({ tipo: "fin", modo: fase.tipo === "cartas" ? "limpieza" : "desuscribir", items: [...items.current] });
    else setFase({ ...fase, indice: siguiente } as Fase);
  };

  const volver = () => {
    setFase({ tipo: "lista" });
    items.current = [];
  };

  const resumenPrevio = [
    resumen.un_clic.length && `${resumen.un_clic.length} se hacen solas`,
    resumen.enlace.length && `${plural(resumen.enlace.length, "te abre su página", "te abren su página")} para confirmar`,
    resumen.mail.length && `${plural(resumen.mail.length, "es un borrador", "son borradores")} en Gmail para enviar`,
  ].filter(Boolean);

  return (
    <aside className="poda" aria-label="Lista de poda">
      <button className="cerrar" onClick={p.onMinimizar} aria-label="Minimizar lista de poda" title="Minimizar">–</button>
      <h2>✂ Lista de poda · {p.bolsa.length}</h2>

      {p.bolsa.length === 0 && (
        <p className="tenue">
          Vacía. Sumá empresas con <strong>Ctrl+clic</strong> en el árbol o en la lista, con las casillas, o con el botón <strong>+</strong> del panel de una rama gruesa.
        </p>
      )}

      {fase.tipo === "lista" && p.bolsa.length > 0 && (
        <>
          <p className="tenue explicacion">
            <strong>Desuscribir</strong> corta los mails · <strong>Pedir borrado</strong> hace que eliminen tus datos.
          </p>

          <div className="acciones-generales">
            <button className="boton chico principal" disabled={paraBaja.length === 0} onClick={() => desuscribir(paraBaja.map((f) => f.plan))}>
              {paraBaja.length === 0 ? "Nada para desuscribir" : paraBaja.length === p.bolsa.length ? `Desuscribir todas (${paraBaja.length})` : `Desuscribir ${plural(paraBaja.length, "pendiente", "pendientes")}`}
            </button>
            <button className="boton chico" disabled={paraBorrado.length === 0} onClick={() => pedirBorrado(paraBorrado.map((f) => f.id))}>
              {paraBorrado.length === 0 ? "Borrado ya pedido" : paraBorrado.length === p.bolsa.length ? `Pedir borrado de todas (${paraBorrado.length})` : `Pedir borrado de ${plural(paraBorrado.length, "pendiente", "pendientes")}`}
            </button>
          </div>
          {resumenPrevio.length > 0 && (
            <p className="tenue resumen-previo">Al desuscribir: {resumenPrevio.join(", ")}.</p>
          )}

          <ul className="filas-poda">
            {filas.map((f) => (
              <li key={f.id}>
                <div className="fila-titulo">
                  <button className="link" onClick={() => p.onSeleccionar(f.id)}>{etiqueta(f.id)}</button>
                  <span className={`chip-metodo ${f.plan.metodo}`} title={QUE_PASA[f.plan.metodo].largo}>{QUE_PASA[f.plan.metodo].corto}</span>
                  <button className="mini" onClick={() => p.onQuitar(f.id)} aria-label={`Quitar ${etiqueta(f.id)}`}>×</button>
                </div>
                <div className="fila-botones">
                  <button
                    className={`boton mini-boton ${f.baja.aviso ? "aviso" : ""}`}
                    disabled={!f.baja.habilitado}
                    title={f.baja.detalle ?? QUE_PASA[f.plan.metodo].largo}
                    onClick={() => desuscribir([f.plan])}
                  >
                    {f.baja.texto}
                  </button>
                  <button
                    className={`boton mini-boton ${f.borrado.aviso ? "aviso" : ""}`}
                    disabled={!f.borrado.habilitado}
                    title={f.borrado.detalle ?? "Te armamos la carta legal y la enviás desde tu Gmail."}
                    onClick={() => pedirBorrado([f.id])}
                  >
                    {f.borrado.texto}
                  </button>
                </div>
                {(f.baja.aviso ? f.baja.detalle : null) && <small className="estado-previo aviso">{f.baja.detalle}</small>}
                {(f.borrado.aviso ? f.borrado.detalle : null) && <small className="estado-previo aviso">{f.borrado.detalle}</small>}
                {!f.baja.aviso && !f.baja.habilitado && f.baja.detalle && f.plan.metodo !== "ninguno" && <small className="estado-previo">{f.baja.detalle}</small>}
              </li>
            ))}
          </ul>

          <div className="acciones-poda">
            {hechas.length > 0 && (
              <button className="boton chico" onClick={() => hechas.forEach((f) => p.onQuitar(f.id))}>
                Quitar las ya hechas ({hechas.length})
              </button>
            )}
            <button className="boton chico" onClick={p.onVaciar}>Vaciar lista</button>
          </div>
          {p.esDemo && <p className="tenue">En la demo las bajas se simulan: no se envía nada.</p>}
        </>
      )}

      {fase.tipo === "automatica" && (
        <div className="progreso-poda">
          <p>Bajas automáticas: {fase.hechas} de {fase.total}</p>
          <div className="barra"><i style={{ width: `${(fase.hechas / Math.max(1, fase.total)) * 100}%` }} /></div>
          <p className="tenue">Se envían de a una, en segundo plano. No tenés que hacer nada.</p>
          <button className="boton chico" onClick={() => (cancelar.current = true)}>Detener</button>
        </div>
      )}

      {fase.tipo === "una_por_una" && (() => {
        const plan = fase.cola[fase.indice];
        return (
          <div className="tarjeta-paso">
            <p className="tenue">Baja {fase.indice + 1} de {fase.cola.length} · de a una, para no abrir cientos de pestañas</p>
            <h3 className="nombre-paso">{etiqueta(plan.entidadId)}</h3>
            <p>{QUE_PASA[plan.metodo].largo} Después volvé acá.</p>
            {!p.esDemo && plan.destino && plan.metodo === "enlace" && (
              <a className="boton" href={plan.destino} target="_blank" rel="noopener noreferrer">
                Abrir página de baja ↗
              </a>
            )}
            {!p.esDemo && plan.destino && plan.metodo === "mail" && (() => {
              const m = parsearMailto(plan.destino);
              const asunto = m.asunto || "Unsubscribe";
              const cuerpo = m.cuerpo || "Por favor, dejen de enviarme correos a esta dirección. / Please unsubscribe me.";
              return (
                <>
                  <a className="boton" href={enlaceGmailRedactar({ para: m.para, asunto, cuerpo, cuenta: p.cuenta })} target="_blank" rel="noopener noreferrer">
                    Abrir mail de baja en Gmail ↗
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

      {fase.tipo === "nombre" && (
        <div className="tarjeta-paso">
          <p>Para la carta necesitamos tu nombre y apellido. Queda guardado solo en este navegador.</p>
          <input className="buscador" value={nombreTemporal} onChange={(e) => setNombreTemporal(e.target.value)} placeholder="Nombre Apellido" autoFocus />
          <div className="acciones-poda">
            <button
              className="boton chico principal"
              disabled={!nombreTemporal.trim()}
              onClick={() => { p.onNombre(nombreTemporal.trim()); setFase({ tipo: "cartas", cola: fase.cola, indice: 0 }); }}
            >
              Seguir con {plural(fase.cola.length, "la carta", "las cartas")}
            </button>
            <button className="boton chico" onClick={volver}>Cancelar</button>
          </div>
        </div>
      )}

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
            <p className="tenue">Carta {fase.indice + 1} de {fase.cola.length} · abrila en Gmail, enviala y volvé</p>
            <h3 className="nombre-paso">{etiqueta(id)}</h3>
            {armada ? (
              <>
                <p className="tenue">{armada.plantilla.referencias_legales[0]} · plazo: {armada.plantilla.plazo_respuesta_dias} días {armada.plantilla.tipo_plazo}</p>
                <pre className="carta">{armada.carta.cuerpo}</pre>
                {!destinatario && <p className="advertencia">No tenemos el mail de privacidad de esta empresa: buscalo en su política de privacidad (suele ser privacidad@ o privacy@).</p>}
                <div className="acciones-poda">
                  <a
                    className="boton chico principal"
                    href={enlaceGmailRedactar({ para: destinatario, asunto: armada.carta.asunto, cuerpo: armada.carta.cuerpo, cuenta: p.cuenta })}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    Abrir borrador en Gmail ↗
                  </a>
                  <button
                    className="boton chico"
                    onClick={() => navigator.clipboard?.writeText(`${armada.carta.asunto}\n\n${armada.carta.cuerpo}`).then(() => setCopiado(true)).catch(() => setCopiado(false))}
                  >
                    {copiado ? "¡Copiada!" : "Copiar carta"}
                  </button>
                  <a className="link" href={enlaceBorrador(destinatario, armada.carta.asunto, armada.carta.cuerpo)}>otro programa</a>
                </div>
                <div className="acciones-poda">
                  <button className="boton chico principal" onClick={() => { p.onReclamoRegistrado(id, armada.plantilla); avanzar(true); }}>
                    Ya la envié{fase.indice + 1 < fase.cola.length ? " · siguiente" : ""}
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

      {fase.tipo === "fin" && (() => {
        const ok = fase.items.filter((i) => i.resultado === "hecha");
        const faltaBorrar = fase.modo === "desuscribir" ? ok.map((i) => i.id).filter((id) => botonBorrado(p.borradoDe(id), p.retencionDe(id)).habilitado) : [];
        return (
          <div className="tarjeta-paso">
            {fase.modo === "desuscribir" ? (
              <>
                <p className="exito">✓ Listo: se pidió la baja a {plural(ok.length, "empresa", "empresas")}. No tenés que hacer nada más.</p>
                <p className="tenue">
                  Pasan al montón de <strong>ramas podadas</strong> (en gris, en el piso). Tienen <strong>48 horas</strong> para cumplir: en tu próximo
                  escaneo después de ese plazo verificamos que no te manden más publicidad. Si te siguen escribiendo, vuelven al árbol.
                </p>
              </>
            ) : (
              <>
                <p className="exito">✓ Listo: {plural(ok.length, "pedido de borrado registrado", "pedidos de borrado registrados")}.</p>
                <p className="tenue">La ley les da 5 días hábiles para responder. Si no responden, el botón vuelve como "Reclamar de nuevo".</p>
              </>
            )}
            <ul className="resultados">
              {fase.items.map((i) => (
                <li key={i.id} className={i.resultado}>
                  {i.resultado === "hecha" ? "✓" : i.resultado === "salteada" ? "–" : "✕"} {etiqueta(i.id)}
                  <small>{i.resultado === "hecha" ? (fase.modo === "desuscribir" ? "baja pedida" : "carta enviada") : i.resultado === "salteada" ? "salteada" : "falló"}</small>
                </li>
              ))}
            </ul>
            {faltaBorrar.length > 0 && (
              <div className="siguiente-paso">
                <p>¿Y ahora? Darte de baja corta los mails, pero <strong>tus datos siguen ahí</strong>.</p>
                <button className="boton chico principal" onClick={() => pedirBorrado(faltaBorrar)}>
                  Pedir borrado de {faltaBorrar.length === 1 ? "esta empresa" : `estas ${faltaBorrar.length}`} →
                </button>
              </div>
            )}
            <div className="acciones-poda">
              <button className="boton chico" onClick={volver}>Volver a la lista</button>
            </div>
          </div>
        );
      })()}
    </aside>
  );
}
