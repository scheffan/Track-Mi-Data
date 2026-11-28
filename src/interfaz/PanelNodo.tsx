import type { Catalogo } from "../modelo/catalogo";
import type { Categoria, DatosUsuario, EstadoAccion, TipoAccion } from "../modelo/esquemas";
import type { Nodo } from "../modelo/arbol";
import { COLOR_ESTADO, ETIQUETA_ESTADO } from "../escena/colores";

const CATEGORIA: Record<Categoria, string> = {
  broker: "Data broker",
  red_social: "Red social",
  cuenta_vieja: "Cuenta vieja",
  articulo: "Artículo o resultado de búsqueda",
  servicio: "Servicio",
  finanzas: "Finanzas",
  estado: "Estado",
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

const DATO: Record<string, string> = {
  nombre: "nombre",
  email: "mail",
  telefono: "teléfono",
  direccion: "dirección",
  dni: "DNI",
  fecha_nacimiento: "fecha de nacimiento",
  password: "contraseña",
  historial_compras: "compras",
  ubicacion: "ubicación",
  foto: "foto",
  datos_financieros: "datos financieros",
  publicaciones: "publicaciones",
};

interface Props {
  nodo: Nodo;
  catalogo: Catalogo;
  datos: DatosUsuario;
  aviso: string | null;
  onSimularBorrado: (entidadId: string) => void;
  onCerrar: () => void;
}

export function PanelNodo({ nodo, catalogo, datos, aviso, onSimularBorrado, onCerrar }: Props) {
  if (nodo.entidad_id === null) {
    return (
      <aside className="panel">
        <button className="cerrar" onClick={onCerrar} aria-label="Cerrar">×</button>
        <h2>{nodo.etiqueta}</h2>
        <p>
          {nodo.nivel === "nucleo"
            ? "Sos vos. De acá salen las raíces: los lugares a los que les diste tus datos a propósito."
            : "El tronco: por acá viajan tus datos entre empresas, brokers y filtraciones hasta llegar a la copa."}
        </p>
      </aside>
    );
  }

  const entidad = catalogo.entidades.find((e) => e.id === nodo.entidad_id)!;
  const acciones = datos.acciones.filter((a) => nodo.hallazgo_ids.includes(a.hallazgo_id));
  const nivel =
    nodo.nivel === "raiz"
      ? "Raíz: se los diste vos"
      : nodo.nivel === "tronco"
        ? "Intermediario: redistribuye datos"
        : "Hoja: llegaron sin que los dieras";
  const puedeBorrar = !nodo.cae && !entidad.retencion_legal.aplica;

  return (
    <aside className="panel" style={{ borderColor: COLOR_ESTADO[nodo.estado] }}>
      <button className="cerrar" onClick={onCerrar} aria-label="Cerrar">×</button>
      <p className="subtitulo">{CATEGORIA[entidad.categoria]} · {nivel}</p>
      <h2>{entidad.nombre}</h2>
      <span className="chip" style={{ color: COLOR_ESTADO[nodo.estado], borderColor: COLOR_ESTADO[nodo.estado] }}>
        {ETIQUETA_ESTADO[nodo.estado]}
      </span>

      <h3>Qué datos tuyos tiene</h3>
      <div className="chips">
        {nodo.datos_expuestos.map((d) => (
          <span key={d} className="chip tenue">{DATO[d] ?? d}</span>
        ))}
      </div>

      {entidad.retencion_legal.aplica && (
        <>
          <h3>Por qué no se puede borrar</h3>
          <p>{entidad.retencion_legal.motivo}.</p>
          {entidad.retencion_legal.referencia && <p className="tenue">{entidad.retencion_legal.referencia}</p>}
        </>
      )}

      <h3>Acciones</h3>
      {acciones.length === 0 ? (
        <p className="tenue">Todavía no hiciste nada con esta entidad.</p>
      ) : (
        <ul className="acciones">
          {acciones.map((a) => (
            <li key={a.id}>
              {TIPO_ACCION[a.tipo]} · <strong>{ESTADO_ACCION[a.estado]}</strong>
              {a.vence_el && a.estado === "enviado" ? ` · vence el ${a.vence_el.split("-").reverse().join("/")}` : ""}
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

      {puedeBorrar && (
        <button className="boton" onClick={() => onSimularBorrado(entidad.id)}>
          Simular borrado
        </button>
      )}
      {aviso && <p className="aviso">{aviso}</p>}
      {!entidad.verificado && <p className="tenue pie">Datos de catálogo pendientes de verificación.</p>}
    </aside>
  );
}
