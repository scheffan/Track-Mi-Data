/**
 * Modo sin Google: cómo bajar tus mails y elegir el archivo. Nada se sube a ningún lado.
 */
import { useRef } from "react";

export function ImportarCorreo({ onArchivo, onCerrar, ocupado }: { onArchivo: (f: File) => void; onCerrar: () => void; ocupado: boolean }) {
  const entrada = useRef<HTMLInputElement>(null);
  return (
    <aside className="poda importar-correo" aria-label="Usar un archivo de mis mails">
      <button className="cerrar" onClick={onCerrar} aria-label="Cerrar">×</button>
      <h2>Usar un archivo de mis mails</h2>
      <p>
        Sin conectar tu cuenta ni dar permisos: bajás tus mails y la app lee <strong>solo los encabezados</strong> (remitente,
        asunto y fecha) <strong>en tu navegador</strong>. El archivo no se sube a ningún lado.
      </p>

      <h3>Con Gmail (Google Takeout)</h3>
      <ol>
        <li>
          Entrá a{" "}
          <a href="https://takeout.google.com/" target="_blank" rel="noreferrer">takeout.google.com ↗</a>.
        </li>
        <li>Tocá «Anular selección» y marcá solo <strong>Correo</strong>.</li>
        <li>«Paso siguiente» → «Crear exportación». Google te avisa por mail cuando está lista (puede tardar horas).</li>
        <li>Descargá el .zip y <strong>descomprimilo</strong>: adentro hay un archivo <code>.mbox</code>.</li>
        <li>Elegilo acá abajo.</li>
      </ol>

      <h3>Con otros correos</h3>
      <p className="tenue">
        Thunderbird o Apple Mail pueden exportar carpetas en formato .mbox. Outlook exporta .pst, que todavía no se puede leer.
      </p>

      <button className="boton principal" onClick={() => entrada.current?.click()} disabled={ocupado}>
        Elegir archivo .mbox
      </button>
      <p className="tenue">
        Los archivos grandes (varios GB) funcionan: se leen de a pedazos. Al terminar podés borrar el archivo de tu
        computadora; el árbol queda guardado en este navegador.
      </p>
      <input
        ref={entrada}
        type="file"
        accept=".mbox,application/mbox,text/plain"
        hidden
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = "";
          if (f) onArchivo(f);
        }}
      />
    </aside>
  );
}
