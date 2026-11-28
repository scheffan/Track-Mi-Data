# Cómo exportar tu correo para Track-Mi-Data

Track-Mi-Data lee tu correo **dentro de tu navegador**: el archivo nunca se sube a ningún servidor. Solo se leen los encabezados de cada mail (remitente, asunto, fecha y enlace de baja); el contenido de los mensajes se saltea.

## Gmail (Google Takeout)

1. Entrá a **takeout.google.com** con tu cuenta.
2. Tocá **"Anular la selección"** para destildar todo.
3. Bajá hasta **Correo** y tildalo. Si querés, en "Se incluyen todos los datos de Correo" podés elegir solo algunas etiquetas (por ejemplo, sacar Spam y Papelera).
4. **Siguiente paso** → destino: "Enviar enlace de descarga por correo" · frecuencia: "Exportar una vez" · tipo: **.zip**.
5. **Crear exportación.** Google puede tardar desde minutos hasta un par de días, según el tamaño de tu casilla. Te avisa por mail cuando está lista.
6. Descargá el .zip y descomprimilo. Adentro, en la carpeta del correo, hay un archivo **.mbox** (por ejemplo, "Todos los mensajes, incluidos Spam y Papelera.mbox"). Ese es el archivo que se carga en Track-Mi-Data.

> Los nombres de los botones pueden cambiar con el tiempo o según el idioma de tu cuenta.

## Outlook / Hotmail

Outlook.com exporta en formato .pst, no en MBOX. La forma más simple:

1. Instalá **Thunderbird** (gratis) y agregá tu cuenta de Outlook.
2. Instalá el complemento **ImportExportTools NG**.
3. Clic derecho sobre la carpeta (por ejemplo, Bandeja de entrada) → ImportExportTools NG → **Exportar carpeta** → formato **mbox**.

## Lo que viene: sin exportar nada

Para automatizarlo, la idea es conectar Gmail directamente (con permiso de solo lectura de encabezados), también procesado en el navegador. Google exige una verificación de seguridad para apps públicas que leen correo; para uso personal y de prueba se puede usar en modo "testing" con usuarios autorizados.
