/**
 * Seguimiento: una tabla con todo lo que pediste y en qué quedó, sin tener que buscar en el árbol.
 * Mails (baja) y Datos (borrado) en columnas separadas: cortar los mails no es borrar los datos.
 */
import { useEffect, useState } from "react";
import { corta } from "../modelo/poda";
import { resumir, TEXTO_FALTA, type FilaSeguimiento, type Grupo } from "../modelo/seguimiento";
import { COLOR_BORRADO, ETIQUETA_BORRADO } from "../escena/colores";

function textoBaja(f: FilaSeguimiento): { texto: string; clase: string } {
  const b = f.baja;
  switch (b.tipo) {
    case "ninguna":
      return { texto: "—", clase: "tenue" };
    case "esperando":
      return { texto: `⏳ Esperando hasta el ${corta(b.vence)}`, clase: "espera" };
    case "verificada":
      return { texto: `✓ Verificada · baja ${corta(b.fecha)}`, clase: "ok" };
    case "sigue_escribiendo":
      return { texto: "⚠ Siguió escribiendo", clase: "mal" };
    case "resuscripcion":
      return { texto: "⚠ Te volviste a suscribir", clase: "mal" };
  }
}

function textoBorrado(f: FilaSeguimiento): string {
  const e = f.borrado;
  switch (e.tipo) {
    case "ninguno":
      return "Sin pedir: todavía tiene tus datos";
    case "enviado":
      return `Carta ${corta(e.fecha)}${e.vence ? ` · plazo ${corta(e.vence)}` : ""}`;
    case "respondio":
      return `${e.posible ? "Posible respuesta" : "Respondió"} ${corta(e.cuando)}`;
    case "rebotado":
      return `Rebotó (${e.para || "dirección inexistente"})`;
    case "vencido":
      return `Venció sin respuesta · carta ${corta(e.fecha)}`;
    case "rechazado":
      return `Rechazó el pedido · carta ${corta(e.fecha)}`;
    case "confirmado":
      return "✓ Confirmó el borrado";
  }
}

const FILTROS: { id: Grupo | "todas"; texto: string }[] = [
  { id: "falta", texto: "Falta hacer algo" },
  { id: "esperando", texto: "Esperando" },
  { id: "listo", texto: "Listas" },
  { id: "todas", texto: "Todas" },
];

export function Seguimiento({ filas, onIr, onCerrar, onDescargar }: {
  filas: FilaSeguimiento[];
  /** Ir a la empresa: abre su panel, donde están los botones de cada acción. */
  onIr: (id: string) => void;
  onCerrar: () => void;
  onDescargar?: () => void;
}) {
  const r = resumir(filas);
  useEffect(() => {
    const esc = (e: KeyboardEvent) => e.key === "Escape" && onCerrar();
    document.addEventListener("keydown", esc);
    return () => document.removeEventListener("keydown", esc);
  }, [onCerrar]);
  const [filtro, setFiltro] = useState<Grupo | "todas">(r.falta ? "falta" : "todas");
  const [texto, setTexto] = useState("");
  const normalizar = (t: string) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  const q = normalizar(texto.trim());
  // Al buscar se mira en todas, sin importar el filtro elegido.
  const visibles = q ? filas.filter((f) => normalizar(f.etiqueta).includes(q)) : filtro === "todas" ? filas : filas.filter((f) => f.grupo === filtro);
  const n = (g: Grupo | "todas") => (g === "todas" ? filas.length : filas.filter((f) => f.grupo === g).length);

  return (
    <section className="seguimiento" aria-label="Seguimiento de pedidos">
      <div className="seguimiento-cabecera">
        <h2>Seguimiento</h2>
        <button className="minimizar" onClick={onCerrar} aria-label="Cerrar seguimiento" title="Cerrar (Esc)">×</button>
      </div>

      {filas.length === 0 ? (
        <p className="tenue">Todavía no le pediste nada a ninguna empresa. Elegí una en el árbol y tocá Desuscribir o Pedir borrado.</p>
      ) : (
        <>
          <div className="resumen-seguimiento">
            <div>
              <h3>Mails (bajas)</h3>
              <p><b className="ok">{r.bajas.verificadas}</b> verificadas · <b className="espera">{r.bajas.esperando}</b> esperando · <b className="mal">{r.bajas.volvieron}</b> volvieron</p>
              <small className="tenue">Se verifica sola: si dejó de mandarte publicidad.</small>
            </div>
            <div>
              <h3>Datos (borrado)</h3>
              <p>
                <b className="ok">{r.borrados.confirmados}</b> confirmados · <b className="espera">{r.borrados.enviados}</b> cartas en plazo ·{" "}
                <b className="ojo">{r.borrados.respondieron}</b> respondieron · <b className="mal">{r.borrados.rebotaron + r.borrados.vencidos}</b> rebotaron o vencieron ·{" "}
                <b>{r.borrados.sinPedir}</b> sin pedir
              </p>
              <small className="tenue">Solo se confirma cuando la empresa responde que borró: nadie puede verificarlo desde afuera.</small>
            </div>
          </div>

          <input
            className="buscador"
            value={texto}
            onChange={(e) => setTexto(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && visibles[0] && onIr(visibles[0].id)}
            placeholder="Buscar empresa (vivo o seco)…"
            aria-label="Buscar empresa en el seguimiento"
          />
          <div className="chips filtros-seguimiento">
            {FILTROS.map((f) => (
              <button key={f.id} className={`chip-filtro ${filtro === f.id ? "activo" : ""}`} style={{ "--c": "#00e5ff" } as React.CSSProperties} onClick={() => setFiltro(f.id)}>
                {f.texto} ({n(f.id)})
              </button>
            ))}
          </div>

          <div className="tabla-seguimiento" role="table">
            <div className="fila encabezado" role="row">
              <span role="columnheader">Empresa</span>
              <span role="columnheader">Mails</span>
              <span role="columnheader">Datos</span>
              <span role="columnheader">Qué falta</span>
            </div>
            {visibles.map((f) => {
              const b = textoBaja(f);
              return (
                <div className="fila" role="row" key={f.id}>
                  <span role="cell">
                    <button className="link" onClick={() => onIr(f.id)}>{f.etiqueta}</button>
                    {f.podada && <small className="tenue"> · árbol seco</small>}
                  </span>
                  <span role="cell" className={b.clase}>{b.texto}</span>
                  <span role="cell" style={{ color: COLOR_BORRADO[f.borrado.tipo] }} title={ETIQUETA_BORRADO[f.borrado.tipo]}>{textoBorrado(f)}</span>
                  <span role="cell">
                    {f.falta === "esperar" || f.falta === "nada" ? (
                      <span className={f.falta === "nada" ? "ok" : "tenue"}>{f.grupo === "esperando" && f.falta !== "esperar" ? "Esperar la baja" : TEXTO_FALTA[f.falta]}</span>
                    ) : f.grupo === "esperando" ? (
                      <span className="tenue">Esperar la baja</span>
                    ) : (
                      <button className="boton chico" onClick={() => onIr(f.id)}>{TEXTO_FALTA[f.falta]} →</button>
                    )}
                  </span>
                </div>
              );
            })}
            {visibles.length === 0 && <p className="tenue">Nada en esta lista.</p>}
          </div>
          {onDescargar && (
            <button className="boton chico" onClick={onDescargar}>Descargar como planilla (.csv)</button>
          )}
        </>
      )}
    </section>
  );
}
