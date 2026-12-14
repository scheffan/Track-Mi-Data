import type { Catalogo } from "../modelo/catalogo";
import type { Categoria, DatoExpuesto, DatosUsuario, EstadoAccion, TipoAccion } from "../modelo/esquemas";
import type { Arbol, Nodo } from "../modelo/arbol";
import { esBiometrico, NOMBRE_DATO, NOMBRE_FAMILIA, ORDEN_CATEGORIAS } from "../modelo/datos";
import { nivel } from "../modelo/prioridad";
import { corta, enlaceGmailRemitente, estadoBorrado, jurisdiccionPara } from "../modelo/poda";
import { AAIP, enlaceHilo, textoDenuncia, type Clasificacion } from "../modelo/correspondencia";
import type { Entidad, Accion } from "../modelo/esquemas";
import { useState } from "react";
import { AvisoPlantilla } from "./AvisoPlantilla";
import { AccionesEmpresa, type PropsAcciones } from "./AccionesEmpresa";
import { enlaceHibp, URL_HIBP, type Filtracion } from "../modelo/filtraciones";
import type { Remitente } from "../escaneo/clasificador";
import { COLOR_APAGADO, COLOR_BORRADO, COLOR_ESTADO, COLOR_FAMILIA, ETIQUETA_BORRADO, ETIQUETA_ESTADO } from "../escena/colores";

const CATEGORIA: Record<Categoria, string> = {
  broker: "Data broker",
  red_social: "Red social",
  cuenta_vieja: "Cuenta vieja",
  articulo: "Artículo o resultado de búsqueda",
  servicio: "Servicio",
  finanzas: "Finanzas",
  compras: "Compras",
  salud: "Salud (datos sensibles)",
  hogar: "Servicios del hogar",
  entretenimiento: "Juegos y entretenimiento",
  viajes: "Viajes y transporte",
  educacion: "Educación",
  estado: "Estado",
  laboral: "Laboral",
  suscripcion: "Suscripción",
  desconocida: "Cuenta o servicio (sin clasificar)",
};

const TIPO_ACCION: Record<TipoAccion, string> = {
  baja_newsletter: "Baja de newsletter",
  reclamo_supresion: "Reclamo de supresión",
  opt_out_broker: "Opt-out del broker",
  cierre_cuenta: "Cierre de cuenta",
  cambio_password: "Cambio de contraseña",
  activar_2fa: "Activar 2FA",
  no_llame: "Registro No Llame",
  tapar_resultado: "Tapar el resultado",
};

const ESTADO_ACCION: Record<EstadoAccion, string> = {
  pendiente: "pendiente",
  enviado: "enviado",
  vencido: "vencido",
  resuelto: "resuelto",
  rechazado: "rechazado",
};

const AVISO_BIOMETRICO =
  "Es un dato biométrico: si se filtra, no lo podés cambiar como una contraseña. En Europa el GDPR lo trata como categoría especial cuando se usa para identificarte. Conviene saber exactamente quién lo tiene y pedir que lo borren donde no haga falta.";

interface Props {
  nodo: Nodo;
  arbol: Arbol;
  catalogo: Catalogo;
  datos: DatosUsuario;
  aviso: string | null;
  onBorrar: (entidadId: string, soloDatos?: DatoExpuesto[]) => void;
  onSeleccionar: (id: string) => void;
  onCerrar: () => void;
  /** En "mi árbol" los borrados se marcan a mano y se puede descartar lo que no es tuyo. */
  modo: "demo" | "mio";
  onDescartar?: (entidadId: string) => void;
  /** Ramas gruesas: si está abierta en el árbol y cómo abrirla o cerrarla. */
  abierto?: boolean;
  onAlternarGrupo?: (grupoId: string) => void;
  /** Lista de poda. */
  bolsa: Set<string>;
  onAlternarBolsa: (id: string) => void;
  /** Lo que se sabe del remitente (mi árbol): direcciones, últimos asuntos. */
  remitente?: Remitente;
  cuenta?: string;
  /** La lista de poda está abierta abajo: el panel se achica para no pisarla. */
  conPoda?: boolean;
  /** Mi árbol: leíste la respuesta de la empresa y nos decís qué dijo. */
  onClasificar?: (entidadId: string, c: Clasificacion) => void;
  /** Para la denuncia: tu nombre y tu mail. */
  nombre?: string;
  /** Ramas gruesas del árbol seco: sumar a la poda las que todavía tienen tus datos. */
  onAgregarABolsa?: (ids: string[]) => void;
  /** Mi árbol: mover la empresa a otra categoría (queda guardado y gana sobre lo deducido). */
  onMoverCategoria?: (entidadId: string, c: Categoria) => void;
  /** Empresas: lo necesario para desuscribir o pedir el borrado directo desde el panel. */
  acciones?: Omit<PropsAcciones, "nodo">;
  /** Filtraciones conocidas de esta empresa (Have I Been Pwned). */
  filtraciones?: Filtracion[] | null;
}

export function PanelNodo(props: Props) {
  const { nodo, onCerrar, conPoda } = props;
  return (
    <aside className={`panel ${conPoda ? "con-poda" : ""}`} style={{ borderColor: bordeDe(nodo) }}>
      <button className="cerrar" onClick={onCerrar} aria-label="Cerrar">×</button>
      {nodo.nivel === "nucleo" && (
        <>
          <h2>Vos</h2>
          <p>Las raíces son tus datos: de acá salen, suben por el tronco y terminan como hojas en cada empresa que los tiene.</p>
        </>
      )}
      {nodo.nivel === "tronco" && nodo.podada && (
        <>
          <h2>Árbol seco</h2>
          <p>Las empresas de las que te desuscribiste, por categoría. Ya no te escriben, pero muchas todavía tienen tus datos: el color de cada una dice en qué está el pedido de borrado.</p>
        </>
      )}
      {nodo.nivel === "tronco" && !nodo.podada && (
        <>
          <h2>Internet</h2>
          <p>El tronco: por acá viajan tus datos entre empresas, brokers y filtraciones hasta llegar a cada rama.</p>
        </>
      )}
      {nodo.nivel === "grupo" && <PanelGrupo {...props} />}
      {nodo.nivel === "dato" && <PanelRaiz {...props} />}
      {nodo.nivel === "rama" && <PanelRama {...props} />}
      {nodo.nivel === "hoja" && <PanelHoja {...props} />}
    </aside>
  );
}

const fechaCorta = (f: string) => f.split("-").reverse().join("/");

function bordeDe(n: Nodo): string {
  if (n.podada) return n.nivel === "rama" ? COLOR_BORRADO[n.borrado.tipo] : "#8a94a8";
  if (n.nivel === "rama") return COLOR_ESTADO[n.estado];
  if (n.familia) return COLOR_FAMILIA[n.familia];
  return "var(--cian)";
}

function PanelGrupo({ nodo, arbol, abierto, onAlternarGrupo, onSeleccionar, bolsa, onAlternarBolsa, onAgregarABolsa }: Props) {
  const ramas = arbol.nodos
    .filter((n) => n.nivel === "rama" && n.grupo === nodo.id)
    .sort((a, b) => b.prioridad - a.prioridad);
  return (
    <>
      <p className="subtitulo">{nodo.podada ? "Árbol seco" : "Rama gruesa"} · {ramas.length} empresas</p>
      <h2>{nodo.etiqueta}</h2>
      {nodo.podada && (() => {
        const sinPedido = ramas.filter((r) => r.borrado.tipo === "ninguno" || r.borrado.tipo === "vencido" || r.borrado.tipo === "rechazado");
        const conDatos = ramas.filter((r) => r.borrado.tipo !== "confirmado").length;
        return (
          <>
            <p className="tenue">
              Árbol seco: te desuscribiste de estas empresas. {conDatos ? <><strong>{conDatos} todavía tienen tus datos</strong>.</> : "Todas confirmaron el borrado."} El
              color dice en qué está el borrado; si alguna te vuelve a escribir, regresa al árbol vivo.
            </p>
            {sinPedido.length > 0 && onAgregarABolsa && (
              <button className="boton chico principal" onClick={() => onAgregarABolsa(sinPedido.map((r) => r.id))}>
                Pedir borrado de {sinPedido.length === 1 ? "la que falta" : `las ${sinPedido.length} que faltan`} →
              </button>
            )}
          </>
        );
      })()}
      {onAlternarGrupo && (
        <button
          className="boton chico"
          onClick={() => onAlternarGrupo(nodo.id)}
          title={abierto ? "Oculta sus empresas en el árbol 3D (no borra nada)" : "Muestra sus empresas en el árbol 3D"}
        >
          {abierto ? `– Minimizar rama (${ramas.length})` : `+ Expandir rama (${ramas.length})`}
        </button>
      )}
      <h3>Empresas, de mayor a menor prioridad</h3>
      <p className="tenue">+ o Ctrl+clic: sumar a la lista de poda</p>
      <ul className="lista-grupo">
        {ramas.map((r) => (
          <li key={r.id} className={bolsa.has(r.id) ? "en-bolsa" : ""}>
            <button
              className={`mini ${bolsa.has(r.id) ? "activo" : ""}`}
              onClick={() => onAlternarBolsa(r.id)}
              aria-label={bolsa.has(r.id) ? `Quitar ${r.etiqueta} de la poda` : `Sumar ${r.etiqueta} a la poda`}
              aria-pressed={bolsa.has(r.id)}
            >
              {bolsa.has(r.id) ? "✓" : "+"}
            </button>
            <button className="link" onClick={(e) => (e.ctrlKey || e.metaKey ? onAlternarBolsa(r.id) : onSeleccionar(r.id))}>
              {r.etiqueta}
            </button>
            {nodo.podada ? (
              <small style={{ color: COLOR_BORRADO[r.borrado.tipo] }}>{ETIQUETA_BORRADO[r.borrado.tipo]}</small>
            ) : (
              <span className={`prioridad ${nivel(r.prioridad)}`}>{nivel(r.prioridad)}</span>
            )}
          </li>
        ))}
      </ul>
    </>
  );
}

function PanelRaiz({ nodo, arbol, catalogo, onSeleccionar }: Props) {
  const dato = nodo.dato!;
  const nombres = new Map(catalogo.entidades.map((e) => [e.id, e.nombre]));
  const borradas = arbol.nodos.filter((n) => n.nivel === "hoja" && n.dato === dato && n.cae).length;
  return (
    <>
      <p className="subtitulo">Raíz · {NOMBRE_FAMILIA[nodo.familia!]}</p>
      <h2>Tu {NOMBRE_DATO[dato].toLowerCase()}</h2>
      <p>
        Está en <strong>{nodo.ramas.length}</strong> {nodo.ramas.length === 1 ? "lugar" : "lugares"}
        {borradas > 0 ? ` (ya lo borraste de ${borradas})` : ""}.
      </p>
      {esBiometrico(dato) && <p className="alerta">⚠ {AVISO_BIOMETRICO}</p>}
      <h3>Quién lo tiene</h3>
      <ul className="lista-links">
        {nodo.ramas.map((r) => (
          <li key={r}>
            <button className="link" onClick={() => onSeleccionar(r)}>{nombres.get(r) ?? r}</button>
          </li>
        ))}
      </ul>
    </>
  );
}

function PanelRama({ nodo, arbol, catalogo, datos, aviso, onBorrar, onSeleccionar, modo, onDescartar, bolsa, onAlternarBolsa, remitente, cuenta, onClasificar, nombre, acciones: accionesDirectas, onMoverCategoria, filtraciones }: Props) {
  const hallazgo = datos.hallazgos.find((h) => nodo.hallazgo_ids.includes(h.id));
  const entidad = catalogo.entidades.find((e) => e.id === nodo.entidad_id)!;
  const acciones = datos.acciones.filter((a) => nodo.hallazgo_ids.includes(a.hallazgo_id));
  const hojas = arbol.nodos.filter((n) => n.nivel === "hoja" && n.entidad_id === nodo.id);
  const puedeBorrar = !entidad.retencion_legal.aplica;
  const quedan = hojas.filter((h) => !h.cae);
  const borrado = estadoBorrado(acciones);
  const enDemo = modo === "demo";

  return (
    <>
      <p className="subtitulo">
        {onMoverCategoria ? (
          <select
            className="mover-categoria"
            value={entidad.categoria}
            onChange={(e) => onMoverCategoria(entidad.id, e.target.value as Categoria)}
            aria-label="Mover a otra categoría"
            title="¿Está mal clasificada? Movela: tu elección queda guardada."
          >
            {ORDEN_CATEGORIAS.map((c) => (
              <option key={c} value={c}>{CATEGORIA[c]}</option>
            ))}
          </select>
        ) : (
          CATEGORIA[entidad.categoria]
        )}{" "}
        · {nodo.consentida ? "Rama propia: se los diste vos" : "Rama ajena: llegaron sin que los dieras"}
      </p>
      <h2>{entidad.nombre}</h2>
      {nodo.podada ? (
        <span className="chip" style={{ color: COLOR_BORRADO[nodo.borrado.tipo], borderColor: COLOR_BORRADO[nodo.borrado.tipo] }}>
          ✂ Podada · {ETIQUETA_BORRADO[nodo.borrado.tipo]}
        </span>
      ) : (
        <span className="chip" style={{ color: COLOR_ESTADO[nodo.estado], borderColor: COLOR_ESTADO[nodo.estado] }}>
          {ETIQUETA_ESTADO[nodo.estado]}
        </span>
      )}{" "}
      <span className={`prioridad ${nivel(nodo.prioridad)}`} title={`${nodo.prioridad} puntos`}>
        prioridad {nivel(nodo.prioridad)}
      </span>

      {filtraciones?.length ? <AvisoFiltraciones filtraciones={filtraciones} /> : null}

      {accionesDirectas && <AccionesEmpresa key={nodo.id} nodo={nodo} {...accionesDirectas} />}

      {nodo.baja.tipo !== "ninguna" && (
        <div className={`historial-baja ${nodo.podada ? "podada" : "aviso"}`}>
          <strong>{nodo.podada ? "✂ Rama podada" : "⚠ Volvió al árbol"}</strong>
          <p>
            Baja pedida el {corta(nodo.baja.fecha)}
            {nodo.baja.tipo === "esperando" && ` · se verifica después del ${corta(nodo.baja.vence)} (48 h)`}
            {nodo.baja.tipo !== "esperando" && ` → ${nodo.baja.detalle}`}
          </p>
          {nodo.podada && (
            <p className="tenue">
              {nodo.baja.tipo === "esperando" ? "Si te vuelve a mandar publicidad después del plazo, regresa al árbol" : "Dejó de mandarte publicidad"}. Ojo: todavía tiene tus datos.
            </p>
          )}
        </div>
      )}

      {remitente && (
        <>
          <h3>Qué es</h3>
          <p className="tenue">
            {remitente.mensajes} mails{remitente.primero ? ` · desde ${fechaCorta(remitente.primero)}` : ""}
            {remitente.ultimo ? ` · último ${fechaCorta(remitente.ultimo)}` : ""}
          </p>
          {remitente.direcciones?.length ? <p className="direcciones">{remitente.direcciones.join(" · ")}</p> : null}
          {remitente.asuntos?.length ? (
            <ul className="asuntos">
              {remitente.asuntos.map((a, i) => (
                <li key={i}>
                  <span>“{a.asunto}”</span>
                  {a.fecha && <small>{fechaCorta(a.fecha)}</small>}
                </li>
              ))}
            </ul>
          ) : (
            <p className="tenue">Volvé a escanear para ver los asuntos de sus últimos mails.</p>
          )}
          <a className="boton chico" href={enlaceGmailRemitente(remitente.dominio, cuenta)} target="_blank" rel="noopener noreferrer">
            Ver sus mails en Gmail ↗
          </a>
        </>
      )}

      <h3>Sus hojas: tus datos que tiene</h3>
      {nodo.podada && (
        <p className="tenue">{nodo.datos.map((d) => NOMBRE_DATO[d]).join(" · ")}</p>
      )}
      <ul className="hojas">
        {hojas.map((h) => (
          <li key={h.id} className={h.cae ? "borrada" : ""}>
            <button className="link" onClick={() => onSeleccionar(h.id)}>
              <i style={{ background: h.cae ? COLOR_APAGADO : COLOR_FAMILIA[h.familia!] }} />
              {NOMBRE_DATO[h.dato!]}
              {esBiometrico(h.dato!) && !h.cae ? " ⚠" : ""}
            </button>
            {enDemo && puedeBorrar && !h.cae && (
              <button className="mini" onClick={() => onBorrar(entidad.id, [h.dato!])}>borrar</button>
            )}
          </li>
        ))}
      </ul>

      {entidad.retencion_legal.aplica && (
        <>
          <h3>Por qué no se puede borrar</h3>
          <p>{entidad.retencion_legal.motivo}.</p>
          {entidad.retencion_legal.referencia && <p className="tenue">{entidad.retencion_legal.referencia}</p>}
        </>
      )}

      <h3>Acciones</h3>
      {acciones.length === 0 ? (
        <p className="tenue">Todavía no hiciste nada con esta empresa.</p>
      ) : (
        <ul className="acciones">
          {acciones.map((a) => (
            <li key={a.id}>
              {TIPO_ACCION[a.tipo]}
              {a.datos ? ` (${a.datos.map((d) => NOMBRE_DATO[d].toLowerCase()).join(", ")})` : ""} ·{" "}
              <strong>{ESTADO_ACCION[a.estado]}</strong>
              {a.fecha_envio ? ` · ${corta(a.fecha_envio)}` : ""}
              {a.vence_el && a.estado === "enviado" ? ` · vence el ${a.vence_el.split("-").reverse().join("/")}` : ""}
              {a.respuesta && <small className="respuesta">{a.respuesta}</small>}
            </li>
          ))}
        </ul>
      )}

      {entidad.contacto_baja && (
        <>
          <h3>Cómo pedir la baja</h3>
          <p>{entidad.contacto_baja}</p>
        </>
      )}

      {hallazgo?.fuente_deteccion === "correo" && (
        <>
          <h3>Cómo lo detectamos</h3>
          <p>
            Por tus mails ({hallazgo.nota}). Confianza <strong>{hallazgo.confianza}</strong>: los datos son deducidos, revisalos.
          </p>
        </>
      )}

      {enDemo && puedeBorrar && quedan.length > 0 && (
        <button className="boton chico secundario" onClick={() => onBorrar(entidad.id)}>
          Simular borrado de todo
        </button>
      )}
      {borrado.tipo !== "ninguno" && (
        <PedidoBorrado
          entidad={entidad}
          acciones={acciones}
          cuenta={cuenta ?? ""}
          dominio={remitente?.dominio ?? entidad.dominio}
          nombre={nombre ?? ""}
          onClasificar={!enDemo && onClasificar ? (c) => onClasificar(entidad.id, c) : undefined}
        />
      )}
      <button className="boton chico secundario" onClick={() => onAlternarBolsa(entidad.id)}>
        {bolsa.has(entidad.id) ? "✓ En la lista de poda (quitar)" : "✂ Sumar a la lista de poda"}
      </button>
      {modo === "mio" && onDescartar && (
        <button className="boton chico secundario" onClick={() => onDescartar(entidad.id)}>
          No es mío: descartar
        </button>
      )}
      {aviso && <p className="aviso">{aviso}</p>}
      {!entidad.verificado && <p className="tenue pie">Datos de catálogo pendientes de verificación.</p>}
    </>
  );
}

/** Línea de tiempo del pedido de borrado: carta, plazo, respuesta, y qué hacer en cada caso. */
const formatoCuentas = new Intl.NumberFormat("es-AR", { notation: "compact", maximumFractionDigits: 1 });

/** Filtraciones conocidas de la empresa: qué se filtró y cuándo, y cómo revisar si estabas vos. */
function AvisoFiltraciones({ filtraciones }: { filtraciones: Filtracion[] }) {
  const grave = filtraciones.some((f) => f.grave);
  return (
    <div className={`aviso-filtracion ${grave ? "grave" : ""}`}>
      <p>
        <strong>⚠ {filtraciones.length === 1 ? "Hackearon a esta empresa" : `Hackearon a esta empresa ${filtraciones.length} veces`}</strong>
        {grave && " · incluye contraseñas, tarjetas o documentos"}
      </p>
      <p>Alguien entró a sus sistemas y se publicaron datos de sus usuarios. Si tenías cuenta en esa fecha, los tuyos pueden estar ahí.</p>
      <ul>
        {filtraciones.slice(0, 3).map((f) => (
          <li key={f.id}>
            <a href={enlaceHibp(f.id)} target="_blank" rel="noreferrer">{f.titulo} ↗</a> · {f.fecha.slice(0, 7)} · {formatoCuentas.format(f.cuentas)} cuentas
            {!f.verificada && " · sin verificar"}
            <br />
            <small>Se expusieron: {f.datos.join(", ")}</small>
          </li>
        ))}
      </ul>
      <p className="tenue">
        Eso no confirma que los tuyos estén ahí. Para saberlo, escribí tu mail en{" "}
        <a href={URL_HIBP} target="_blank" rel="noreferrer">haveibeenpwned.com ↗</a>: Track-Mi-Data no lo manda a ningún lado.
        Si estabas, cambiá esa contraseña (y donde la repetiste) y pedí el borrado.
      </p>
    </div>
  );
}

function PedidoBorrado({ entidad, acciones, cuenta, dominio, nombre, onClasificar }: {
  entidad: Entidad;
  acciones: Accion[];
  cuenta: string;
  dominio: string;
  nombre: string;
  onClasificar?: (c: Clasificacion) => void;
}) {
  const [copiado, setCopiado] = useState(false);
  const e = estadoBorrado(acciones);
  const carta = acciones.filter((a) => a.tipo !== "baja_newsletter" && a.fecha_envio).sort((a, b) => (b.fecha_envio ?? "").localeCompare(a.fecha_envio ?? ""))[0];
  if (e.tipo === "ninguno" || !carta) return null;
  const jur = jurisdiccionPara(entidad);
  const denuncia = textoDenuncia({
    empresa: entidad.nombre, dominio, nombre, email: cuenta, fechaEnvio: carta.fecha_envio!, vence: carta.vence_el, codigo: carta.codigo, jurisdiccion: jur,
  });
  const verEnGmail = carta.hilo ? enlaceHilo(carta.hilo, cuenta) : enlaceGmailRemitente(dominio, cuenta);
  return (
    <div className={`pedido-borrado ${e.tipo}`}>
      <h3>Pedido de borrado</h3>
      <ol className="linea-tiempo">
        <li className="hecho">Carta enviada el {corta(carta.fecha_envio!)}{carta.codigo ? <small> · {carta.codigo}</small> : null}</li>
        {carta.vence_el && <li className={e.tipo === "vencido" ? "mal" : ""}>Plazo legal hasta el {corta(carta.vence_el)}</li>}
        {e.tipo === "respondio" && <li className="ojo">✉ {e.posible ? "Posible respuesta" : "Respondió"} el {corta(e.cuando)}</li>}
        {e.tipo === "confirmado" && <li className="hecho">✓ Confirmó el borrado</li>}
        {e.tipo === "rechazado" && <li className="mal">✕ Rechazó el pedido</li>}
        {e.tipo === "vencido" && <li className="mal">Venció sin respuesta</li>}
        {e.tipo === "rebotado" && <li className="mal">✕ Rebotó: {e.para || "la dirección"} no existe. Probá otra con "Probar otra dirección".</li>}
        {e.tipo === "enviado" && e.nota && <li>{e.nota}</li>}
      </ol>

      {(e.tipo === "respondio" || e.tipo === "enviado") && (
        <>
          <p className="tenue">
            {e.tipo === "respondio"
              ? "No leemos el contenido de tus mails: abrilo y contanos qué dijo."
              : "Si te respondieron (por mail o por otro medio), contanos qué dijeron."}
            {e.tipo === "respondio" && e.posible && " Lo detectamos por el asunto: puede no ser la respuesta a tu carta."}
          </p>
          <a className="boton chico" href={verEnGmail} target="_blank" rel="noopener noreferrer">
            {e.tipo === "respondio" ? "Abrir la respuesta en Gmail ↗" : "Ver la carta en Gmail ↗"}
          </a>
          {onClasificar && (
            <div className="clasificar">
              <button className="boton chico" onClick={() => onClasificar("confirmo")}>✓ Confirmó el borrado</button>
              <button className="boton chico" onClick={() => onClasificar("rechazo")}>✕ Lo rechazó</button>
              <button className="boton chico" onClick={() => onClasificar("pide_datos")}>? Pide más datos</button>
            </div>
          )}
        </>
      )}

      {(e.tipo === "vencido" || e.tipo === "rechazado") && (
        <div className="denuncia">
          <p>
            {e.tipo === "vencido" ? "No respondieron a tiempo." : "Rechazaron tu pedido."}{" "}
            {jur === "UE_GDPR" ? "Podés reclamar ante la autoridad de protección de datos de tu país." : "Podés hacer una denuncia gratuita ante la AAIP."}
          </p>
          {jur !== "UE_GDPR" && <p className="tenue">{AAIP.pasos}</p>}
          <pre className="carta">{denuncia}</pre>
          <AvisoPlantilla ley={jur === "UE_GDPR" ? "el RGPD europeo" : "la Ley 25.326"} />
          <div className="acciones-poda">
            <button className="boton chico" onClick={() => navigator.clipboard?.writeText(denuncia).then(() => setCopiado(true)).catch(() => setCopiado(false))}>
              {copiado ? "¡Copiado!" : "Copiar texto de la denuncia"}
            </button>
            {jur !== "UE_GDPR" && (
              <a className="boton chico" href={AAIP.url} target="_blank" rel="noopener noreferrer">Ir a la AAIP ↗</a>
            )}
          </div>
          <p className="tenue pie">Borrador sin revisión de un abogado.</p>
        </div>
      )}
    </div>
  );
}

function PanelHoja({ nodo, catalogo, aviso, onBorrar, onSeleccionar, modo }: Props) {
  const entidad = catalogo.entidades.find((e) => e.id === nodo.entidad_id)!;
  const dato = nodo.dato!;
  return (
    <>
      <p className="subtitulo">Hoja · {NOMBRE_FAMILIA[nodo.familia!]}</p>
      <h2>{NOMBRE_DATO[dato]}</h2>
      <p>
        Esta hoja es una copia de tu {NOMBRE_DATO[dato].toLowerCase()} que tiene{" "}
        <button className="link" onClick={() => onSeleccionar(entidad.id)}>{entidad.nombre}</button>.
      </p>
      {nodo.cae && <p className="tenue">Ya la borraste.</p>}
      {esBiometrico(dato) && !nodo.cae && <p className="alerta">⚠ {AVISO_BIOMETRICO}</p>}
      <p>
        <button className="link" onClick={() => onSeleccionar(`dato:${dato}`)}>
          Ver todos los lugares donde está
        </button>
      </p>
      {entidad.retencion_legal.aplica ? (
        <p className="tenue">No se puede borrar: {entidad.retencion_legal.motivo}.</p>
      ) : (
        !nodo.cae &&
        modo === "demo" && (
          <button className="boton chico secundario" onClick={() => onBorrar(entidad.id, [dato])}>
            Simular borrado de esta hoja
          </button>
        )
      )}
      {aviso && <p className="aviso">{aviso}</p>}
    </>
  );
}
