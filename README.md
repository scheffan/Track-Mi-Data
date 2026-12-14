# Track-Mi-Data 🌳

**Un árbol 3D que muestra dónde están tus datos personales, cómo viajaron y qué podés hacer para sacarlos de ahí.**

Las **raíces** son tus datos: nombre, DNI, mail, domicilio, datos bancarios, biométricos… Suben por el **tronco** (internet) hasta las **ramas**, que son las empresas que los tienen: gruesas si se los diste vos, finas y punteadas si llegaron por terceros. Cada rama tiene su **follaje**: cada hoja es una copia de una de tus raíces viviendo en esa empresa. Tocás una raíz y ves dónde terminó ese dato; borrás un dato y su hoja cae. Los datos biométricos se marcan aparte, porque no se pueden cambiar como una contraseña.

> 🚧 **Estado: fase 1 (prototipo 3D con datos ficticios).** Todavía no lee datos reales.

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

## Roadmap

- [x] **Fase 0:** contrato de datos, catálogo semilla (20 entidades), plantillas legales, dataset ficticio y tests
- [x] **Fase 1:** escena 3D neón (raíces, tronco, copa, paquetes de luz, zoom, panel, hojas que caen)
- [ ] **Fase 2:** fuentes reales procesadas en el navegador (tu correo, filtraciones)
  - [x] Lector de MBOX por pedazos en un Web Worker (solo encabezados, ~650 MB/s) — [cómo exportar tu correo](docs/exportar-correo.md)
  - [x] Clasificador: dominio → empresa del catálogo, tipo de mail, datos probables, enlaces de baja
  - [x] **Conexión con Gmail desde el navegador** (permiso `gmail.metadata`: solo encabezados; lee las pestañas Notificaciones, Promociones y Social; el árbol crece en vivo; el permiso se revoca al terminar)
  - [x] Mi árbol guardado solo en el navegador, con "descartar" y "borrar mis datos"
  - [x] Árbol que escala: ramas gruesas por categoría que se abren y cierran, prioridad por empresa, lista con buscador y filtros (estado, relación, tipo de dato, prioridad alta)
  - [x] Detección de procesos laborales (tienen tu CV aunque no sean suscripciones)
  - [ ] Guardado cifrado, actualización incremental, cruce con filtraciones y test de privacidad automático
- [ ] **Fase 3:** acciones
  - [x] Lista de poda (Ctrl+clic en el árbol o la lista, casillas, botón + en cada rama gruesa, "sumar todas las filtradas")
  - [x] Modo **Desuscribir**: baja de un clic automática (RFC 8058) de a una en segundo plano; enlaces y mails **de a uno**, con confirmación
  - [x] Modo **Limpieza de datos**: carta legal por empresa (Ley 25.326 o GDPR), de a una, con copiar y abrir borrador
  - [x] Verificación en el siguiente escaneo: si la empresa sigue escribiendo después de 48 h, la baja vence
  - [x] Navegación con flechas (↑ ↓ en la lista, ← → entre vecinos, Espacio para sumar a la poda)
  - [ ] Bajas por mail y cartas enviadas automáticamente (permiso de solo envío), catálogo de borrado, filtraciones
- [ ] **Fase 4:** demo de identidad verificable ("soy mayor de 18" sin mostrar el DNI)
- [ ] **Fase 5:** QA documentado y demo pública

## Bases abiertas que usamos

- [datenanfragen/data](https://github.com/datenanfragen/data) (CC0): contactos de privacidad de miles de empresas.
- [JustDeleteMe](https://github.com/jdm-contrib/jdm) (MIT): enlaces directos para borrar cuentas.
- [Have I Been Pwned](https://haveibeenpwned.com/) (CC BY 4.0): filtraciones conocidas de cada empresa. Se bajan solo si tocás el botón; la app nunca manda tu mail.

Vienen dentro del sitio (la app no las consulta por internet). Detalle y cómo regenerarlas en [src/datos/fuentes/ATRIBUCION.md](src/datos/fuentes/ATRIBUCION.md).

## Contribuir

El catálogo es un JSON abierto: podés sumar entidades con un pull request. Las entidades entran con `verificado: false` hasta que alguien revise sus URLs y pasos de borrado.

## Licencia

[MIT](LICENSE)
