/**
 * Configuración pública de la app.
 *
 * El ID de cliente de Google NO es secreto: viaja dentro de la página y cualquiera puede verlo.
 * Lo que lo protege es la lista de orígenes autorizados en Google Cloud (solo esas direcciones pueden usarlo).
 * El "secreto del cliente" no se usa en apps que corren en el navegador y nunca va en este repo.
 */
export const GOOGLE_CLIENT_ID =
  import.meta.env.VITE_GOOGLE_CLIENT_ID ??
  "588279021604-alplgpo7usnj9lgl8q424eb38sokt9kc.apps.googleusercontent.com";

/** Permiso mínimo: solo encabezados y etiquetas, nunca el cuerpo ni los adjuntos. */
export const GMAIL_SCOPE = "https://www.googleapis.com/auth/gmail.metadata";

/** Direcciones desde las que se puede conectar Gmail (deben coincidir con las autorizadas en Google Cloud). */
export const ORIGENES_CON_GMAIL = ["http://localhost:5173", "http://localhost:4173", "https://scheffan.github.io"];

export function gmailDisponibleAqui(): boolean {
  return typeof window !== "undefined" && ORIGENES_CON_GMAIL.includes(window.location.origin);
}
