/**
 * Autorización con Google Identity Services, 100 % en el navegador.
 * El token de acceso vive solo en memoria (dura ~1 hora) y se revoca al terminar el escaneo.
 */

interface RespuestaToken {
  access_token?: string;
  error?: string;
  error_description?: string;
}

interface ClienteToken {
  requestAccessToken: (opciones?: { prompt?: string }) => void;
}

interface GoogleOAuth2 {
  initTokenClient: (config: {
    client_id: string;
    scope: string;
    callback: (r: RespuestaToken) => void;
    error_callback?: (e: { type: string; message?: string }) => void;
  }) => ClienteToken;
  revoke: (token: string, listo?: () => void) => void;
}

declare global {
  interface Window {
    google?: { accounts: { oauth2: GoogleOAuth2 } };
  }
}

let cargando: Promise<void> | null = null;

/** Carga la librería oficial de Google una sola vez. */
function cargarGis(): Promise<void> {
  if (window.google?.accounts?.oauth2) return Promise.resolve();
  cargando ??= new Promise((resolver, rechazar) => {
    const s = document.createElement("script");
    s.src = "https://accounts.google.com/gsi/client";
    s.async = true;
    s.onload = () => resolver();
    s.onerror = () => {
      cargando = null;
      rechazar(new Error("No se pudo cargar el inicio de sesión de Google. Revisá tu conexión."));
    };
    document.head.appendChild(s);
  });
  return cargando;
}

/** Abre la ventana de Google y devuelve un token de acceso con el permiso pedido. */
export async function pedirToken(clientId: string, scope: string): Promise<string> {
  await cargarGis();
  return new Promise((resolver, rechazar) => {
    const cliente = window.google!.accounts.oauth2.initTokenClient({
      client_id: clientId,
      scope,
      callback: (r) => {
        if (r.access_token) resolver(r.access_token);
        else rechazar(new Error(traducirError(r.error, r.error_description)));
      },
      error_callback: (e) => rechazar(new Error(traducirError(e.type, e.message))),
    });
    cliente.requestAccessToken({ prompt: "" });
  });
}

/** Revoca el permiso: Google deja de aceptar ese token. */
export async function revocarToken(token: string): Promise<void> {
  await cargarGis();
  await new Promise<void>((resolver) => window.google!.accounts.oauth2.revoke(token, resolver));
}

function traducirError(codigo?: string, detalle?: string): string {
  switch (codigo) {
    case "popup_closed":
      return "Cerraste la ventana de Google antes de terminar.";
    case "popup_failed_to_open":
      return "El navegador bloqueó la ventana de Google. Permití las ventanas emergentes para este sitio.";
    case "access_denied":
      return "No se dio el permiso. Sin permiso no podemos leer tus encabezados.";
    default:
      return detalle || codigo || "Algo falló al conectar con Google.";
  }
}
