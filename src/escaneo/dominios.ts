/**
 * Utilidades de dominios: llevar "mail.news.mercadolibre.com.ar" a su dominio base
 * ("mercadolibre.com.ar") y a su "marca" ("mercadolibre").
 *
 * Usa una lista corta de sufijos de dos niveles comunes en la región. No es la Public Suffix List
 * completa: alcanza para emparejar remitentes con el catálogo y se puede ampliar.
 */

const SUFIJOS_DOBLES = new Set([
  "com.ar", "gob.ar", "org.ar", "net.ar", "edu.ar", "gov.ar", "mil.ar", "int.ar",
  "com.br", "gov.br", "org.br", "net.br",
  "com.mx", "gob.mx", "org.mx",
  "com.uy", "gub.uy", "com.py", "com.bo", "com.pe", "gob.pe", "com.co", "gov.co", "com.ve", "com.ec",
  "gob.cl",
  "co.uk", "org.uk", "ac.uk", "gov.uk",
  "com.au", "net.au", "org.au",
  "co.jp", "co.kr", "com.tr", "gov.tr", "com.es", "com.cn", "co.in", "co.za",
]);

/** Proveedores de correo personal: sus remitentes son personas, no empresas. */
export const CORREO_PERSONAL = new Set([
  "gmail.com", "googlemail.com", "outlook.com", "hotmail.com", "hotmail.com.ar", "live.com", "live.com.ar",
  "msn.com", "yahoo.com", "yahoo.com.ar", "icloud.com", "me.com", "mac.com", "proton.me", "protonmail.com",
  "aol.com", "gmx.com", "zoho.com", "fibertel.com.ar", "speedy.com.ar", "arnet.com.ar",
]);

export function dominioBase(host: string): string {
  const partes = host.toLowerCase().replace(/\.$/, "").split(".").filter(Boolean);
  if (partes.length <= 2) return partes.join(".");
  const ultimosDos = partes.slice(-2).join(".");
  return SUFIJOS_DOBLES.has(ultimosDos) ? partes.slice(-3).join(".") : ultimosDos;
}

/** "mercadolibre.com.ar" → "mercadolibre". */
export function marca(base: string): string {
  return base.split(".")[0];
}

/** Código de país (ISO) a partir del dominio, o "ZZ" si no se puede saber. */
export function paisDeDominio(base: string): string {
  const tld = base.split(".").pop() ?? "";
  return /^[a-z]{2}$/.test(tld) && tld !== "io" && tld !== "co" && tld !== "me" ? tld.toUpperCase() : "ZZ";
}
