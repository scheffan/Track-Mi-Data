/**
 * Baja de un clic (RFC 8058) desde el navegador.
 *
 * El estándar pide un POST a la URL https del encabezado, con el cuerpo
 * "List-Unsubscribe=One-Click" (formulario url-encoded). Un formulario oculto que apunta a un
 * iframe oculto hace exactamente eso, sin que la empresa tenga que habilitar nada especial.
 * No podemos leer la respuesta (es de otro sitio): la confirmación llega con el siguiente
 * escaneo, cuando la empresa deja de escribir.
 */

const ESPERA_MAXIMA_MS = 10000;

export function enviarBajaUnClic(url: string): Promise<void> {
  if (!url.startsWith("https:")) return Promise.reject(new Error("La baja de un clic solo funciona con direcciones https"));

  return new Promise((resolver) => {
    const nombre = `baja-${Math.random().toString(36).slice(2)}`;
    const marco = document.createElement("iframe");
    marco.name = nombre;
    marco.hidden = true;
    marco.setAttribute("referrerpolicy", "no-referrer");

    const formulario = document.createElement("form");
    formulario.method = "POST";
    formulario.action = url;
    formulario.target = nombre;
    formulario.enctype = "application/x-www-form-urlencoded";
    formulario.hidden = true;
    const campo = document.createElement("input");
    campo.type = "hidden";
    campo.name = "List-Unsubscribe";
    campo.value = "One-Click";
    formulario.appendChild(campo);

    let terminado = false;
    const limpiar = () => {
      if (terminado) return;
      terminado = true;
      setTimeout(() => {
        marco.remove();
        formulario.remove();
      }, 500);
      resolver();
    };
    marco.addEventListener("load", limpiar);
    setTimeout(limpiar, ESPERA_MAXIMA_MS);

    document.body.append(marco, formulario);
    formulario.submit();
  });
}
