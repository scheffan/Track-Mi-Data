# Track-Mi-Data 🌳

**Un árbol 3D que muestra dónde están tus datos personales, cómo viajaron y qué podés hacer para sacarlos de ahí.**

Las raíces son lo que diste a propósito (tu banco, tus apps). El tronco es internet: cesiones entre empresas, data brokers, filtraciones. La copa es donde terminaron tus datos sin que se los dieras. Cada hoja tiene un semáforo y un botón para darte de baja, pedir el borrado o, si no se puede borrar, taparlo. Cuando un borrado se concreta, la hoja cae.

> 🚧 **Estado: fase 1 (prototipo 3D con datos ficticios).** Todavía no lee datos reales.

## Principios

1. **Local-first.** Tus datos personales nunca salen de tu navegador. No hay una base de datos central con datos de personas.
2. **IA sin datos personales.** La IA ayuda a armar el catálogo (procesos de borrado, plantillas legales), no recibe tu nombre ni tu mail. Las cartas se completan en tu navegador.
3. **Código abierto.** Para que puedas verificar todo lo anterior.
4. **Sin promesas imposibles.** No existe un botón de "borrar todo": hay datos que la ley obliga a guardar, copias de respaldo y filtraciones que ya circulan. Track-Mi-Data te muestra con honestidad qué se puede borrar, qué no y cuándo vence.
5. **Solo tus datos.** Antes de mostrar o actuar, verificás que el mail o el teléfono son tuyos.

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

- origen `consentido` → **raíz**
- entidades que redistribuyen datos → **tronco**
- origen `cedido`, `filtracion` o `publicado` → **hoja**
- estado de las acciones → **color**: sin acción · en proceso · vencido · rechazado · retenido por ley · asegurado · resuelto (la hoja cae)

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
- [ ] **Fase 3:** acciones (bajas, cartas por ley, catálogo de borrado, priorización de filtraciones, seguimiento de plazos)
- [ ] **Fase 4:** demo de identidad verificable ("soy mayor de 18" sin mostrar el DNI)
- [ ] **Fase 5:** QA documentado y demo pública

## Contribuir

El catálogo es un JSON abierto: podés sumar entidades con un pull request. Las entidades entran con `verificado: false` hasta que alguien revise sus URLs y pasos de borrado.

## Licencia

[MIT](LICENSE)
