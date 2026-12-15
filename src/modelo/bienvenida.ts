/** Si ya se mostró la bienvenida en este navegador. */
const CLAVE = "track-mi-data:bienvenida-vista";

export function bienvenidaVista(): boolean {
  try {
    return localStorage.getItem(CLAVE) === "1";
  } catch {
    return false;
  }
}

export function marcarBienvenidaVista() {
  try {
    localStorage.setItem(CLAVE, "1");
  } catch {
    // modo privado: se vuelve a mostrar la próxima vez, no pasa nada
  }
}

