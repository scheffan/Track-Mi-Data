# Bases abiertas integradas

| Archivo | Fuente | Licencia | Qué aporta |
|---|---|---|---|
| `contactos.json` | [datenanfragen/data](https://github.com/datenanfragen/data) (Datenanfragen.de e. V.) | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) | Mail o formulario de privacidad de miles de empresas, con la fuente de cada dato |
| `borrar-cuenta.json` | [JustDeleteMe](https://github.com/jdm-contrib/jdm) (Robb Lewis y JDM Contrib Team) | [MIT](https://github.com/jdm-contrib/jdm/blob/master/LICENSE) | Enlace directo para borrar la cuenta en miles de servicios y qué tan difícil es |

Se regeneran con:

```bash
git clone --depth 1 https://github.com/datenanfragen/data /tmp/dn
git clone --depth 1 https://github.com/jdm-contrib/jdm /tmp/jdm
node scripts/importar-fuentes.mjs /tmp/dn /tmp/jdm
```

Los datos vienen dentro del sitio: la app nunca consulta estas bases por internet, así que buscar una empresa no le avisa a nadie.

Si encontrás un dato mal o falta una empresa, lo ideal es corregirlo en la base de origen (así mejora para todos) y volver a importar.

## Have I Been Pwned (opcional, a pedido)

La lista pública de filtraciones de [Have I Been Pwned](https://haveibeenpwned.com/) (Troy Hunt, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)) **no viene dentro del sitio**: se baja solo cuando tocás «Buscar filtraciones conocidas» en Lista y filtros. HIBP ve tu IP, pero no tu mail ni tus empresas; el cruce con tu árbol se hace en tu navegador y la lista queda guardada ahí. Para saber si tu mail está en una filtración, lo escribís vos en su sitio.
