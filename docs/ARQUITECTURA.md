# Arquitectura de Track-Mi-Data

Mapa para saber **qué hace cada parte, por dónde viajan los datos y en qué fase está el proyecto**.
GitHub dibuja los diagramas directamente (son [Mermaid](https://mermaid.js.org/)).

> Regla de oro: **no hay servidor propio.** Todo corre en tu navegador. Lo único que sale es lo que
> le pedimos a Google (encabezados de Gmail) y los pedidos de baja que vos disparás.

---

## 1. Mapa de módulos

Quién usa a quién. Las flechas van del que pide al que responde.

```mermaid
flowchart LR
  subgraph NAV["Tu navegador (todo pasa acá)"]
    direction LR
    UI["interfaz/<br/>App · PanelNodo · AccionesEmpresa<br/>Poda · Explorador · Desplegable"]
    ESC["escena/<br/>3D: disposición, nodos,<br/>líneas, cámara"]
    MOD["modelo/<br/>árbol · vista · poda<br/>correspondencia · respaldo"]
    SCAN["escaneo/<br/>clasificador · dominios<br/>lector MBOX"]
    CON["conexiones/<br/>google · gmail<br/>escaneoGmail · baja"]
    LS[("localStorage<br/>mi árbol + pedidos")]
  end

  G["Google Identity<br/>(permiso)"]
  API["Gmail API<br/>gmail.metadata"]
  EMP["Sitios de las empresas<br/>(baja de un clic)"]
  GM["Gmail web<br/>(borradores de cartas)"]

  UI -- "dibuja" --> ESC
  UI -- "pide árbol / vista / plan" --> MOD
  ESC -- "posiciones" --> MOD
  UI -- "escanear" --> CON
  CON -- "token" --> G
  CON -- "solo encabezados" --> API
  CON -- "agrupa remitentes" --> SCAN
  SCAN -- "hallazgos" --> MOD
  MOD -- "guarda / lee" --> LS
  CON -- "POST RFC 8058" --> EMP
  UI -- "abre borrador" --> GM
```

| Carpeta | Qué hace | Archivos clave |
|---|---|---|
| `src/datos/fuentes/` | **Bases abiertas integradas**: contactos de privacidad de ~2.800 empresas ([datenanfragen/data](https://github.com/datenanfragen/data), CC0) y cómo borrar la cuenta en ~2.700 servicios ([JustDeleteMe](https://github.com/jdm-contrib/jdm), MIT). Vienen dentro del sitio y se cargan aparte. | `contactos.json`, `borrar-cuenta.json`, `ATRIBUCION.md`; se regeneran con `scripts/importar-fuentes.mjs` |
| `src/modelo/` | Lógica pura, sin red: el contrato de datos, cómo se arma el árbol, filtros, bajas, cartas, verificación. **Acá están los tests.** | `esquemas.ts`, `arbol.ts`, `vista.ts`, `poda.ts`, `correspondencia.ts`, `seguimiento.ts`, `miArbol.ts`, `respaldo.ts` |
| `src/escaneo/` | Convierte encabezados de mail en empresas y relaciones, y deduce la categoría (marcas conocidas → palabras del dominio/nombre → pistas en los asuntos). | `clasificador.ts`, `categorias.ts`, `dominios.ts`, `mbox.ts` |
| `src/conexiones/` | Lo único que habla con afuera: Google y las bajas de un clic. | `google.ts`, `gmail.ts`, `escaneoGmail.ts`, `baja.ts` |
| `src/escena/` | El 3D. Solo consume el árbol ya armado. | `disposicion.ts` (testeada), `Escena.tsx`, `Nodo3D.tsx`, `Arista3D.tsx`, `Camara.tsx` |
| `src/interfaz/` | Paneles y botones. **Seguimiento**: tabla de todo lo pedido (mails y datos en columnas separadas) con qué falta en cada empresa; al terminar cada escaneo, resumen de **qué cambió**. El panel de cada empresa tiene sus propios [Desuscribir] y [Pedir borrado]; la lista de poda es para hacerlo en bloque. | `PanelNodo.tsx`, `AccionesEmpresa.tsx`, `Poda.tsx`, `Explorador.tsx` (filtros + búsqueda por nombre o dominio, en los dos árboles), `Seguimiento.tsx`, `Desplegable.tsx`, `botones.ts` |
| `src/App.tsx` | Une todo: estado, teclado, escaneo, respaldo. Barra de arriba: **Lista y filtros · Ver ▾ (árbol, datos, nombres) · Mi Gmail ▾ (escanear, respaldo, borrar)**. | |

---

## 2. Un escaneo, paso a paso

```mermaid
sequenceDiagram
  autonumber
  actor Vos
  participant App as App (navegador)
  participant GIS as Google Identity
  participant API as Gmail API
  participant Mod as modelo/
  participant LS as localStorage

  Vos->>App: "Armar mi árbol con Gmail"
  App->>GIS: pide permiso gmail.metadata
  GIS-->>App: token (solo en memoria)
  App->>API: lista Notificaciones, Promociones, Social
  loop cada mail (20/s, 5 a la vez)
    App->>API: encabezados (From, Subject, Date, List-Unsubscribe)
    App->>App: clasificador agrupa por empresa
  end
  App->>API: lista Enviados (300 más nuevos)
  App->>API: encabezados de los que tienen [TMD-…] y su hilo
  App->>GIS: revoca el token
  App->>Mod: armarMiArbol(remitentes, cartas, pedidos guardados)
  Mod->>Mod: recupera cartas, anota respuestas, verifica bajas
  App->>LS: guarda (nunca sale del navegador)
  App-->>Vos: árbol vivo + árbol seco
```

**Nunca se lee:** el cuerpo de ningún mail ni la pestaña Principal. De Enviados solo se usan los mails con código `[TMD-…]` en el asunto.

---

## 3. De los datos al dibujo

```mermaid
flowchart TB
  R["Remitentes<br/>(lo que leyó el escaneo)"] --> A
  P["Pedidos guardados<br/>(bajas y cartas)"] --> A
  C["Cartas en Enviados<br/>[TMD-…] + respuestas"] --> A
  A["armarMiArbol()<br/>recupera · anota · verifica"] --> D["Datos del usuario<br/>hallazgos + acciones"]
  D --> T["construirArbol()<br/>raíces · tronco · ramas gruesas · ramas · hojas<br/>+ árbol seco para las podadas"]
  T --> V["calcularVista()<br/>filtros · abiertas/cerradas · vivo/podadas/ambos"]
  V --> L["disponer()<br/>posición 3D de cada nodo"]
  L --> E["Escena 3D"]
  V --> X["Lista y filtros<br/>(búsqueda por nombre o dominio)"]
  T --> PN["Panel de cada empresa (acciones directas)<br/>Lista de poda (acciones en bloque)"]
```

---

## 4. Cómo se elige la categoría

```mermaid
flowchart LR
  R["Remitente<br/>(dominio, nombre, asuntos)"] --> M{"¿La elegiste vos<br/>con Mover a…?"}
  M -- sí --> F["Tu categoría"]
  M -- no --> C{"¿Está en el catálogo?"}
  C -- sí --> F2["Categoría del catálogo"]
  C -- no --> L{"¿Proceso laboral?"}
  L -- sí --> LA["Laboral"]
  L -- no --> B{"¿Marca conocida?<br/>galicia, farmacity, telecentro…"}
  B -- sí --> F3["Su categoría"]
  B -- no --> P{"¿Palabras en dominio o nombre?<br/>banco, farma, games, travel…"}
  P -- sí --> F4["Esa categoría"]
  P -- no --> A{"¿2+ asuntos con pistas?<br/>tu turno, resumen de tarjeta…"}
  A -- sí --> F5["Esa categoría"]
  A -- no --> O["Suscripciones (solo publicidad)<br/>u Otras cuentas"]
```

Categorías: Finanzas · Salud ⚠ (datos sensibles, suma prioridad) · Estado · Compras · Servicios del hogar · Viajes y transporte · Juegos y entretenimiento · Educación · Servicios · Cuentas viejas · Redes sociales · Laboral · Suscripciones · Artículos y búsquedas · Data brokers · Otras cuentas.

---

## 5. Ciclo de vida de una empresa

### Mails (desuscribir)

```mermaid
stateDiagram-v2
  direction LR
  [*] --> Viva: aparece en el escaneo
  Viva --> Esperando: Desuscribir (pasa al árbol seco)
  Esperando --> Verificada: pasaron 48 h sin publicidad
  Esperando --> SigueEscribiendo: publicidad después del plazo
  Esperando --> Resuscripta: mail de alta / bienvenida
  Verificada --> Resuscripta: mail de alta / bienvenida
  SigueEscribiendo --> Esperando: Desuscribir de nuevo
  Resuscripta --> Esperando: Desuscribir de nuevo
  note right of Verificada: la prueba es el silencio<br/>(recibos y avisos de seguridad no cuentan)
```

`Esperando` y `Verificada` viven en el **árbol seco**; `SigueEscribiendo` y `Resuscripta` vuelven al **árbol vivo** en naranja.

### Datos (pedir borrado)

```mermaid
stateDiagram-v2
  direction LR
  [*] --> TodaviaTiene
  TodaviaTiene --> CartaEnviada: Pedir borrado (asunto con [TMD-…])
  CartaEnviada --> Respondio: respuesta en el hilo o asunto de privacidad
  CartaEnviada --> Rebotada: aviso de mailer-daemon en el hilo
  Rebotada --> CartaEnviada: Probar otra dirección (la que rebotó no se vuelve a proponer)
  CartaEnviada --> Vencida: pasó el plazo legal sin respuesta
  Respondio --> Borrado: "Confirmó el borrado"
  Respondio --> Rechazado: "Lo rechazó"
  Respondio --> CartaEnviada: "Pide más datos"
  Vencida --> Denuncia: texto listo para la AAIP
  Rechazado --> Denuncia
  Vencida --> CartaEnviada: Reclamar de nuevo
  Borrado --> [*]: las hojas caen
```

Colores en el árbol seco: gris = todavía tiene tus datos · amarillo = carta enviada · celeste = respondió · rojo = rebotó · naranja = venció · violeta = rechazado · rama pelada = borrado.

**A quién va la carta**, de más a menos confiable: catálogo propio → base abierta (datenanfragen) → direcciones desde las que te escribe (sin no-reply) → otra que encuentres vos. Las suposiciones (privacidad@…) quedan aparte y nunca se proponen de entrada. Si la empresa usa formulario web, se ofrece primero.

---

## 6. Dónde se guarda cada cosa (sin servidor)

```mermaid
flowchart LR
  subgraph NAV["Tu navegador"]
    LS[("localStorage<br/>remitentes · bajas · cartas<br/>decisiones · categorías elegidas")]
  end
  subgraph TU["Tu Gmail"]
    ENV["Enviados<br/>cartas con [TMD-…]"]
    HIL["Hilos<br/>respuestas de las empresas"]
  end
  subgraph ARCH["Tus archivos"]
    JSON["respaldo .json"]
    CSV["informe .csv<br/>(constancia para reclamar)"]
  end
  LS -- "Descargar" --> JSON
  LS -- "Descargar" --> CSV
  JSON -- "Importar (une, no pisa)" --> LS
  ENV -- "cada escaneo reconstruye<br/>las cartas" --> LS
  HIL -- "detecta respuestas" --> LS
```

Si borrás el navegador: las **cartas** se recuperan solas desde tus Enviados en el próximo escaneo; las **bajas de un clic** (no son un mail) solo vuelven con el respaldo `.json`.

---

## 7. Hoja de ruta

```mermaid
flowchart LR
  F0["0 · Contrato de datos ✅"] --> F1["1 · Prototipo 3D ✅"] --> F2["2 · Gmail real ✅"] --> F3
  subgraph F3["3 · Acciones"]
    direction TB
    F3a["Poda, bajas, cartas ✅"]
    F3b["Árbol seco, verificación,<br/>respuestas, denuncia, respaldo ✅"]
    F3c["gmail.send · JustDeleteMe ·<br/>HIBP · No Llame ⏳"]
    F3a --> F3b --> F3c
  end
  F3 --> F4["4 · Identidad ⏳"] --> F5["5 · README, GIF,<br/>LinkedIn ⏳"] --> F6["6 · DevSecOps ⏳"] --> F7["7 · Dominio propio y<br/>verificación de Google ⏳"]
```

## 8. Cómo verificar que nada se rompió

| Comando | Qué revisa |
|---|---|
| `npm test` | Los tests de `modelo/`, `escaneo/`, `conexiones/` y `disposicion` |
| `npx tsc -b` | Tipos |
| `npm run lint` | Estilo y errores comunes (oxlint) |
| `npm run build` | Que compile la versión del sitio (con CSP) |
| `npm run build:demo` | La demo en un solo archivo |

GitHub Actions corre lo mismo en cada push (`.github/workflows/ci.yml`) y publica en Pages (`pages.yml`).
