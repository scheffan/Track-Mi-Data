/**
 * Importa bases abiertas al catálogo (se corre a mano, no en el navegador):
 *   node scripts/importar-fuentes.mjs <ruta a datenanfragen/data> <ruta a jdm-contrib/jdm>
 *
 *  - datenanfragen/data (CC0): contactos de privacidad de ~3.000 empresas.
 *  - JustDeleteMe (MIT): enlaces directos para borrar la cuenta en ~2.600 servicios.
 *
 * Genera archivos compactos en src/datos/fuentes/. La app nunca los descarga de internet:
 * vienen dentro del sitio, así que buscar una empresa no le avisa a nadie.
 */
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const [rutaDn, rutaJdm] = process.argv.slice(2);
if (!rutaDn || !rutaJdm) {
  console.error("Uso: node scripts/importar-fuentes.mjs <datenanfragen/data> <jdm-contrib/jdm>");
  process.exit(1);
}
const salida = new URL("../src/datos/fuentes/", import.meta.url);
const hoy = new Date().toISOString().slice(0, 10);

/** Dominio sin "www." ni subdominios comunes. */
const dominio = (url) => {
  try {
    return new URL(url.startsWith("http") ? url : `https://${url}`).hostname.replace(/^(www|m|en|es|help|support|account|accounts|myaccount)\./, "").toLowerCase();
  } catch {
    return "";
  }
};

// ---------- datenanfragen ----------
const empresas = [];
for (const archivo of readdirSync(join(rutaDn, "companies"))) {
  const c = JSON.parse(readFileSync(join(rutaDn, "companies", archivo), "utf8"));
  if (c.nsfw) continue;
  const web = dominio(c.web ?? "");
  const email = (c.email ?? "").trim().toLowerCase();
  const formulario = c.webform ?? "";
  if (!web || (!email && !formulario)) continue;
  // [nombre, dominio, email, formulario, verificada (1/0), otras marcas, fuente]
  empresas.push([c.runs?.[0] ?? c.name, web, email, formulario, c.quality === "verified" ? 1 : 0, (c.runs ?? []).slice(0, 4), c.sources?.[0] ?? ""]);
}
writeFileSync(
  new URL("contactos.json", salida),
  JSON.stringify({ fuente: "datenanfragen/data", licencia: "CC0-1.0", url: "https://github.com/datenanfragen/data", importado: hoy, empresas }) + "\n",
);

// ---------- JustDeleteMe ----------
/** Corta en la última palabra completa, con "…". */
const recortar = (t, n) => (t.length <= n ? t : `${t.slice(0, n).replace(/\s+\S*$/, "")}…`);
const DIFICULTAD = { easy: "f", medium: "m", hard: "d", impossible: "i", limited: "d" };
const sitios = JSON.parse(readFileSync(join(rutaJdm, "_data", "sites.json"), "utf8"));
const cuentas = [];
for (const s of sitios) {
  const dominios = [...new Set([...(s.domains ?? []), dominio(s.url ?? "")].map((d) => d.replace(/^www\./, "").toLowerCase()).filter(Boolean))];
  if (!dominios.length) continue;
  // [nombre, dominios, enlace, dificultad, notas (es o en), email]
  cuentas.push([s.name, dominios.slice(0, 6), s.url ?? "", DIFICULTAD[s.difficulty] ?? "m", recortar(s.notes_es ?? s.notes ?? "", 280), s.email ?? ""]);
}
writeFileSync(
  new URL("borrar-cuenta.json", salida),
  JSON.stringify({ fuente: "JustDeleteMe (jdm-contrib/jdm)", licencia: "MIT", url: "https://github.com/jdm-contrib/jdm", importado: hoy, cuentas }) + "\n",
);

console.log(`contactos: ${empresas.length} · cuentas: ${cuentas.length}`);
