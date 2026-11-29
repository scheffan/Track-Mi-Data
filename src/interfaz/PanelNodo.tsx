import type { Catalogo } from "../modelo/catalogo";
import type { Categoria, DatoExpuesto, DatosUsuario, EstadoAccion, TipoAccion } from "../modelo/esquemas";
import type { Arbol, Nodo } from "../modelo/arbol";
import { esBiometrico, NOMBRE_DATO, NOMBRE_FAMILIA } from "../modelo/datos";
import { nivel } from "../modelo/prioridad";
import { corta, enlaceGmailRemitente, estadoBorrado } from "../modelo/poda";
import type { Remitente } from "../escaneo/clasificador";
import { COLOR_APAGADO, COLOR_ESTADO, COLOR_FAMILIA, ETIQUETA_ESTADO } from "../escena/colores";

const CATEGORIA: Record<Categoria, string> = {
  broker: "Data broker",
  red_social: "Red social",
  cuenta_vieja: "Cuenta vieja",
  articulo: "Artículo o resultado de búsqueda",
  servicio: "Servicio",
  finanzas: "Finanzas",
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
  /** Mi árbol: la empresa respondió que borró tus datos. */
  onConfirmarBorrado?: (entidadId: string) => void;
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
      {nodo.nivel === "tronco" && (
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
  if (n.podada) return "#8a94a8";
  if (n.nivel === "rama") return COLOR_ESTADO[n.estado];
  if (n.familia) return COLOR_FAMILIA[n.familia];
  return "var(--cian)";
}

function PanelGrupo({ nodo, arbol, abierto, onAlternarGrupo, onSeleccionar, bolsa, onAlternarBolsa }: Props) {
  const ramas = arbol.nodos
    .filter((n) => n.nivel === "rama" && n.grupo === nodo.id)
    .sort((a, b) => b.prioridad - a.prioridad);
  return (
    <>
      <p className="subtitulo">{nodo.podada ? "Montón de ramas podadas" : "Rama gruesa"} · {ramas.length} empresas</p>
      <h2>{nodo.etiqueta}</h2>
      {nodo.podada && (
        <p className="tenue">
          Te desuscribiste de estas empresas y no hay señales de que te sigan mandando publicidad. Ojo: <strong>todavía tienen tus datos</strong>,
          salvo las que confirmaron el borrado. Si alguna te vuelve a escribir, regresa al árbol.
        </p>
      )}
      {onAlternarGrupo && (
        <button className="boton chico" onClick={() => onAlternarGrupo(nodo.id)}>
          {abierto ? "Cerrar en el árbol" : "Abrir en el árbol"}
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
            {nodo.podada && r.baja.tipo !== "ninguna" ? (
              <small className="tenue">{r.baja.tipo === "verificada" ? "✓ verificada" : `baja ${corta(r.baja.fecha)}`}</small>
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

function PanelRama({ nodo, arbol, catalogo, datos, aviso, onBorrar, onSeleccionar, modo, onDescartar, bolsa, onAlternarBolsa, remitente, cuenta, onConfirmarBorrado }: Props) {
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
        {CATEGORIA[entidad.categoria]} · {nodo.consentida ? "Rama propia: se los diste vos" : "Rama ajena: llegaron sin que los dieras"}
      </p>
      <h2>{entidad.nombre}</h2>
      {nodo.podada ? (
        <span className="chip" style={{ color: "#8a94a8", borderColor: "#8a94a8" }}>✂ Podada (sigue con tus datos)</span>
      ) : (
        <span className="chip" style={{ color: COLOR_ESTADO[nodo.estado], borderColor: COLOR_ESTADO[nodo.estado] }}>
          {ETIQUETA_ESTADO[nodo.estado]}
        </span>
      )}{" "}
      <span className={`prioridad ${nivel(nodo.prioridad)}`} title={`${nodo.prioridad} puntos`}>
        prioridad {nivel(nodo.prioridad)}
      </span>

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
              {nodo.baja.tipo === "esperando" ? "Si te vuelve a mandar publicidad después del plazo, regresa al árbol." : "Dejó de mandarte publicidad"}. Ojo: todavía tiene tus datos.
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
      {!enDemo && onConfirmarBorrado && (borrado.tipo === "enviado" || borrado.tipo === "vencido") && (
        <button
          className="boton chico secundario"
          onClick={() => onConfirmarBorrado(entidad.id)}
          title="Usalo cuando la empresa te responda que eliminó tus datos. Las hojas caen."
        >
          La empresa confirmó que borró mis datos
        </button>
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
