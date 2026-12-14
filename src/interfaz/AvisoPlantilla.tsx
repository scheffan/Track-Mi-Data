/** Aviso que acompaña a toda carta o denuncia: son plantillas, no asesoramiento legal. */
export function AvisoPlantilla({ ley = "la Ley 25.326" }: { ley?: string }) {
  return (
    <p className="aviso-plantilla">
      Plantilla orientativa basada en {ley}. No es asesoramiento legal: revisala y adaptala antes de enviarla.
    </p>
  );
}
