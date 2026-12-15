# Track-Mi-Data 🌳

**Un árbol 3D que muestra dónde están tus datos personales, cómo viajaron y qué podés hacer para sacarlos de ahí.**

Las **raíces** son tus datos: nombre, DNI, mail, domicilio, datos bancarios, biométricos… Suben por el **tronco** (internet) hasta las **ramas**, que son las empresas que los tienen: gruesas si se los diste vos, finas y punteadas si llegaron por terceros. Cada rama tiene su **follaje**: cada hoja es una copia de una de tus raíces viviendo en esa empresa. Tocás una raíz y ves dónde terminó ese dato; borrás un dato y su hoja cae. Los datos biométricos se marcan aparte, porque no se pueden cambiar como una contraseña.

![El árbol de la demo: raíces con tus datos, tronco y ramas por empresa](docs/captura.png)

**Probalo:** https://scheffan.github.io/Track-Mi-Data/ — arranca con una demo de datos ficticios. Para ver tu árbol, conectá Gmail o usá un archivo de tus mails (Google Takeout), sin dar ningún permiso.

## En 30 segundos

1. **Subís tus mails.** Se leen solo remitente, asunto y fecha, en tu navegador. Nunca el contenido.
2. **Ves quién tiene tus datos.** Cada empresa que te escribió es una rama; las más urgentes, en rojo. Si a una la hackearon, te avisa.
3. **Actuás.** *Desuscribir* corta la publicidad. *Pedir borrado* arma la carta (Ley 25.326 o RGPD), te dice a dónde mandarla según la política de privacidad de la empresa y sigue si respondieron, si venció el plazo o si rebotó.

No hay servidor: nada de lo tuyo se sube a ningún lado.

## Lo que aprendí haciéndolo

La ley te da derecho a que una empresa borre tus datos, pero no la obliga a ofrecer un canal simple. Cada una pide algo distinto (un mail, un formulario, ir a una sucursal, una carta documento), muchas no publican ninguno, y algunas deben guardar datos por ley (bancos, prepagas, servicios públicos). **Borrar tu rastro es un derecho, pero en la práctica es casi imposible para una persona común.** Track-Mi-Data no lo resuelve del todo: lo hace visible, junta los canales oficiales y te acompaña pedido por pedido.

## Principios

1. **Local-first.** Tus datos personales nunca salen de tu navegador. No hay una base de datos central con datos de personas.
2. **IA sin datos personales.** La IA ayuda a armar el catálogo (procesos de borrado, plantillas legales), no recibe tu nombre ni tu mail. Las cartas se completan en tu navegador.
3. **Código abierto.** Para que puedas verificar todo lo anterior.
4. **Sin promesas imposibles.** No existe un botón de "borrar todo": hay datos que la ley obliga a guardar, copias de respaldo y filtraciones que ya circulan. Track-Mi-Data te muestra con honestidad qué se puede borrar, qué no y cuándo vence.
5. **Solo tus datos.** Antes de mostrar o actuar, verificás que el mail o el teléfono son tuyos.

## Cómo se conecta tu Gmail (y por qué es seguro)

- La conexión se hace **desde tu navegador directo a Google**: no hay servidor de Track-Mi-Data en el medio.
- El permiso pedido es `gmail.metadata`: encabezados y etiquetas, **nunca el cuerpo ni los adjuntos**.
- Se leen solo las pestañas donde Gmail pone los mails de empresas (Notificaciones, Promociones y Social). La pestaña Principal no se toca.
- El token vive en memoria y **se revoca automáticamente** al terminar el escaneo.
- Tu árbol queda guardado solo en tu navegador. "Borrar mis datos" lo elimina.

## Modo sin Google: con un archivo de tus mails

Si no querés conectar tu cuenta (o la app todavía no está verificada por Google), podés usar un archivo:

1. Bajá tus mails con [Google Takeout](https://takeout.google.com/) (solo «Correo») y descomprimí el .zip. También sirve un `.mbox` exportado desde Thunderbird o Apple Mail.
2. En la app: **Usar un archivo de mis mails** → elegí el `.mbox`.

Se leen **solo los encabezados**, en tu navegador y de a pedazos (sirve para archivos de varios GB). El archivo no se sube a ningún lado. Igual que con Gmail, encuentra tus cartas con código `[TMD-…]` en Enviados y, por el hilo, si la empresa respondió.

> Las cartas y la denuncia son **plantillas orientativas** basadas en la Ley 25.326 (o el RGPD). No son asesoramiento legal: revisalas antes de enviarlas.

## Modelo de datos

Dos capas separadas, validadas con [Zod](https://zod.dev) en [`src/modelo/esquemas.ts`](src/modelo/esquemas.ts):

| Capa | Pieza | Qué es |
|---|---|---|
| Catálogo (público) | **Entidad** | Una empresa u organismo: categoría, cómo pedir la baja, dificultad, ley aplicable, si hay retención legal |
| Catálogo (público) | **Plantilla** | Una carta legal con variables, plazo de respuesta y referencias |
| Usuario (privado) | **Identificador** | Tu mail, teléfono, usuario o nombre |
| Usuario (privado) | **Hallazgo** | Une un identificador con una entidad: origen, datos expuestos, confianza |
| Usuario (privado) | **Flujo** | El camino de tus datos entre entidades (confirmado o probable) |
| Usuario (privado) | **Acción** | Lo que hiciste: baja, reclamo, cambio de contraseña… con su estado y vencimiento |

[`src/modelo/arbol.ts`](src/modelo/arbol.ts) traduce todo eso al árbol:

- cada tipo de dato → **raíz**, con el color de su familia (identidad, contacto, finanzas, biométricos, actividad, contraseñas)
- cada entidad con hallazgos → **rama** (gruesa si el origen es `consentido`, punteada si es `cedido`, `filtracion` o `publicado`)
- cada dato que tiene cada entidad → **hoja** del follaje de esa rama
- estado de las acciones → **color de la rama**: sin acción · en proceso · vencido · rechazado · retenido por ley · borrado en parte · protegido · borrado
- una acción puede indicar qué datos borra: así cae una hoja sola o todo el follaje

La escena 3D solo consume esa salida: cuando cambia la fuente de datos (demo, tu correo, filtraciones), el dibujo no se toca.

### Leyes soportadas

| Jurisdicción | Pedido | Plazo |
|---|---|---|
| Argentina, Ley 25.326 | Supresión (art. 16) | 5 días hábiles |
| Unión Europea, GDPR | Borrado (art. 17) | 1 mes |
| California, CCPA | Borrado y opt-out (§ 1798.105 y 120) | 45 días |
| Turquía, KVKK | Borrado (art. 7) | 30 días |

⚠️ Las plantillas son **borradores pendientes de revisión legal** y no constituyen asesoramiento jurídico.

## Cómo correrlo

```bash
npm install
npm run dev        # escena 3D con datos ficticios
npm run build:demo # un único index.html autocontenido para publicar la demo
npm test           # tests del contrato de datos
npm run typecheck
```

## Estructura

> 🗺️ Mapa completo con diagramas (módulos, escaneo, ciclo de vida de cada empresa, dónde se guarda cada cosa): [docs/ARQUITECTURA.md](docs/ARQUITECTURA.md)

```
src/
├── modelo/
│   ├── esquemas.ts     # contrato de datos (Zod)
│   ├── catalogo.ts     # carga y valida catálogo y demo
│   ├── integridad.ts   # referencias rotas e ids repetidos
│   ├── plantillas.ts   # completa cartas y calcula vencimientos
│   ├── arbol.ts        # datos → raíces, tronco y hojas
│   ├── simulacion.ts   # "simular borrado" de la demo
│   └── modelo.test.ts
├── escena/
│   ├── disposicion.ts  # dónde va cada nodo en 3D (función pura, testeada)
│   ├── Escena.tsx      # canvas, grilla, estrellas, cámara y resplandor
│   ├── Nodo3D.tsx      # nodos, latido, etiquetas y la hoja que cae
│   ├── Arista3D.tsx    # curvas y paquetes de luz
│   └── colores.ts      # semáforo neón
├── escaneo/
│   ├── mbox.ts         # lector de MBOX por pedazos (solo encabezados)
│   ├── dominios.ts     # dominio base, marca y país
│   ├── clasificador.ts # agrupa por empresa y propone hallazgos
│   └── escaneo.worker.ts
├── interfaz/
│   └── PanelNodo.tsx   # panel con datos, acciones y retención legal
└── datos/
    ├── catalogo/       # entidades y plantillas (públicas)
    └── ficticio/       # persona y empresas inventadas para la demo
```

## Qué hace hoy

- **Dos formas de leer tus mails:** Gmail (permiso `gmail.metadata`, solo encabezados, se revoca al terminar) o un archivo `.mbox` (Google Takeout, Thunderbird, Apple Mail) leído en un Web Worker, de a pedazos.
- **Árbol 3D** por categorías (finanzas, salud, compras, servicios del hogar…), con prioridad por empresa, buscador, filtros y una lista para trabajar.
- **Desuscribir:** baja de un clic (RFC 8058) en segundo plano; enlaces y mails de a uno, con confirmación. Verifica en el siguiente escaneo si la empresa dejó de escribir.
- **Pedir borrado:** carta con código `[TMD-…]` en el asunto; el destinatario sale del catálogo argentino (29 empresas con su canal oficial y la fuente), de bases abiertas o de los remitentes. Plantillas orientativas, no asesoramiento legal.
- **Seguimiento:** encuentra tus cartas en Enviados, detecta respuestas y rebotes, controla el plazo legal y arma la denuncia ante la AAIP.
- **Árbol seco:** las empresas podadas, coloreadas por el estado del borrado.
- **Hackeos:** a pedido, cruza tus empresas con la lista pública de Have I Been Pwned.
- **Respaldo:** todo vive en tu navegador; informe `.csv` y respaldo `.json`.

## Para quien quiera sumar

Está pensado para que alguien más lo pueda continuar. Por dónde empezar:

- `src/App.tsx` arma todo (y está grande: partirlo es una buena primera contribución). `src/modelo/` tiene la lógica pura y testeada; `src/interfaz/` los paneles; `src/escena/` el 3D; `src/escaneo/` y `src/conexiones/` la lectura de mails. Mapa completo en [docs/ARQUITECTURA.md](docs/ARQUITECTURA.md).
- `npm test` corre ~140 pruebas; `npm run build:demo` genera la demo en un solo HTML.
- El catálogo está en `src/datos/catalogo/entidades.json`: cada empresa con `canales`, `fuente_url` y `verificado_el`. Sumar o corregir empresas no requiere programar.

Ideas que quedaron pendientes, de más simple a más ambiciosa:

1. Control mensual del catálogo (GitHub Actions que revisa que cada `fuente_url` siga mostrando el mail y abre un issue si cambió) y aviso en la app si un dato tiene más de un año.
2. Rama fija de **data brokers** (Veraz, Nosis y otros), aunque no te escriban.
3. Recordatorio para repetir pedidos cada pocos meses.
4. Leer exportaciones de Outlook (`.pst`) o archivos `.eml`.
5. Envío opcional desde tu Gmail (`gmail.send`), como hace Mine, sin pasar por servidores.
6. Verificación de la app en Google (dominio propio, política de privacidad, video) para que cualquiera pueda conectar Gmail.
7. Pipeline de seguridad (CodeQL, dependencias, secretos) y un `SECURITY.md` con el modelo de amenazas.

## Bases abiertas que usamos

- [datenanfragen/data](https://github.com/datenanfragen/data) (CC0): contactos de privacidad de miles de empresas.
- [JustDeleteMe](https://github.com/jdm-contrib/jdm) (MIT): enlaces directos para borrar cuentas.
- [Have I Been Pwned](https://haveibeenpwned.com/) (CC BY 4.0): filtraciones conocidas de cada empresa. Se bajan solo si tocás el botón; la app nunca manda tu mail.

Las dos primeras vienen dentro del sitio; la de HIBP se baja solo a pedido. Detalle y cómo regenerarlas en [src/datos/fuentes/ATRIBUCION.md](src/datos/fuentes/ATRIBUCION.md).

## Contribuir

El catálogo es un JSON abierto: podés sumar entidades con un pull request. Las entidades entran con `verificado: false` hasta que alguien revise sus URLs y pasos de borrado.

## Licencia

[MIT](LICENSE)
