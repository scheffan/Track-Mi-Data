/**
 * Deduce la categoría de una empresa que no está en el catálogo, sin leer el contenido de tus mails.
 * En orden:
 *  1. marcas conocidas (sobre todo argentinas),
 *  2. palabras en el dominio o en el nombre del remitente,
 *  3. pistas en los asuntos de sus mails (contadas durante el escaneo),
 *  4. si no alcanza: suscripción (si solo manda publicidad) u "Otras cuentas".
 * Vos siempre podés corregirla con "Mover a…": tu elección gana.
 */
import type { Categoria } from "../modelo/esquemas";
import { contieneMarca } from "./dominios";

/** Marca (primera parte del dominio) → categoría. */
export const MARCAS: Record<string, Categoria> = {
  // Finanzas
  galicia: "finanzas", bancogalicia: "finanzas", santander: "finanzas", bbva: "finanzas", macro: "finanzas", bancomacro: "finanzas",
  icbc: "finanzas", hsbc: "finanzas", bancociudad: "finanzas", bancoprovincia: "finanzas", bancopatagonia: "finanzas",
  supervielle: "finanzas", brubank: "finanzas", uala: "finanzas", naranjax: "finanzas", naranja: "finanzas", lemon: "finanzas",
  belo: "finanzas", personalpay: "finanzas", modo: "finanzas", prex: "finanzas", cuentadni: "finanzas", visa: "finanzas",
  mastercard: "finanzas", americanexpress: "finanzas", amex: "finanzas", paypal: "finanzas", payoneer: "finanzas", wise: "finanzas",
  binance: "finanzas", balanz: "finanzas", iol: "finanzas", invertironline: "finanzas", cocos: "finanzas", nubank: "finanzas",
  revolut: "finanzas", deel: "finanzas", takenos: "finanzas", airtm: "finanzas",
  // Compras
  amazon: "compras", aliexpress: "compras", shein: "compras", temu: "compras", ebay: "compras", fravega: "compras",
  garbarino: "compras", musimundo: "compras", carrefour: "compras", coto: "compras", cotodigital: "compras", jumbo: "compras",
  disco: "compras", dia: "compras", changomas: "compras", easy: "compras", sodimac: "compras", falabella: "compras",
  dafiti: "compras", netshoes: "compras", tiendanube: "compras", adidas: "compras", nike: "compras", zara: "compras",
  hm: "compras", ikea: "compras", walmart: "compras", bestbuy: "compras", shopify: "compras", etsy: "compras",
  mcdonalds: "compras", burgerking: "compras", starbucks: "compras", didi: "viajes",
  // Salud
  farmacity: "salud", farmaonline: "salud", osde: "salud", swissmedical: "salud", galeno: "salud", medife: "salud",
  omint: "salud", sancorsalud: "salud", ioma: "salud", pami: "salud", hospitalitaliano: "salud", hospitalaleman: "salud",
  doctoralia: "salud", llamandoaldoctor: "salud", farmaplus: "salud", simplicity: "salud",
  // Servicios del hogar
  telecentro: "hogar", personal: "hogar", movistar: "hogar", claro: "hogar", telecom: "hogar", fibertel: "hogar",
  directv: "hogar", flow: "hogar", cablevision: "hogar", iplan: "hogar", edenor: "hogar", edesur: "hogar",
  metrogas: "hogar", naturgy: "hogar", aysa: "hogar", camuzzi: "hogar", epec: "hogar", tuenti: "hogar",
  // Juegos y entretenimiento
  steampowered: "entretenimiento", steam: "entretenimiento", epicgames: "entretenimiento", ea: "entretenimiento",
  ubisoft: "entretenimiento", riotgames: "entretenimiento", blizzard: "entretenimiento", battlenet: "entretenimiento",
  playstation: "entretenimiento", xbox: "entretenimiento", nintendo: "entretenimiento", roblox: "entretenimiento",
  arenabreakout: "entretenimiento", garena: "entretenimiento", tencent: "entretenimiento", levelinfinite: "entretenimiento",
  supercell: "entretenimiento", activision: "entretenimiento", twitch: "entretenimiento", netflix: "entretenimiento",
  disneyplus: "entretenimiento", hbomax: "entretenimiento", max: "entretenimiento", primevideo: "entretenimiento",
  paramountplus: "entretenimiento", crunchyroll: "entretenimiento", youtube: "entretenimiento", deezer: "entretenimiento",
  tidal: "entretenimiento", spotify: "entretenimiento", passline: "entretenimiento", ticketek: "entretenimiento",
  allaccess: "entretenimiento", cinemark: "entretenimiento", hoyts: "entretenimiento", ableton: "entretenimiento",
  // Viajes y transporte
  smiles: "viajes", aerolineas: "viajes", latam: "viajes", flybondi: "viajes", jetsmart: "viajes", despegar: "viajes",
  almundo: "viajes", booking: "viajes", airbnb: "viajes", expedia: "viajes", tripadvisor: "viajes", uber: "viajes",
  cabify: "viajes", trivago: "viajes", hostelworld: "viajes", turismocity: "viajes", sube: "viajes", plataforma10: "viajes",
  // Educación
  coursera: "educacion", udemy: "educacion", platzi: "educacion", edx: "educacion", domestika: "educacion",
  duolingo: "educacion", coderhouse: "educacion", digitalhouse: "educacion", khanacademy: "educacion", linkedinlearning: "educacion",
  utn: "educacion", uba: "educacion", unlp: "educacion", ort: "educacion", udesa: "educacion", austral: "educacion",
  freecodecamp: "educacion", codecademy: "educacion", datacamp: "educacion",
  // Redes
  discord: "red_social", reddit: "red_social", pinterest: "red_social", snapchat: "red_social", threads: "red_social",
  bluesky: "red_social", telegram: "red_social", whatsapp: "red_social", tumblr: "red_social", medium: "red_social",
  // Estado
  afip: "estado", arca: "estado", anses: "estado", argentina: "estado", miargentina: "estado", renaper: "estado",
  arba: "estado", agip: "estado", buenosaires: "estado",
};

/** Palabras en el dominio o el nombre del remitente. */
const PALABRAS_NOMBRE: [Categoria, RegExp][] = [
  ["salud", /farma|salud|medic|clinic|hospital|sanatorio|prepaga|odonto|dental|optica|laboratorio|health|pharma/i],
  ["finanzas", /banco|bank|pay\b|wallet|billetera|tarjeta|credit|invest|broker|finanz|seguros|insurance|crypto|exchange/i],
  ["hogar", /telecom|fibra|fiber|internet|cable|movil|mobile|energia|electric|gas\b|aguas|telefon/i],
  ["entretenimiento", /games?|gaming|play|studios|entertainment|stream|music|musica|tickets?|cine/i],
  ["viajes", /travel|viaje|airline|aerol|vuelo|flight|hotel|turismo|rent ?a ?car|bus\b/i],
  ["educacion", /universi|academ|escuela|school|college|curso|course|learn|educa|instituto/i],
  ["compras", /shop|store|tienda|market|mercado|super|delivery|outlet|moda|fashion/i],
];

/** Pistas en los asuntos: se cuentan mail por mail durante el escaneo. */
export const PISTAS_ASUNTO: [Categoria, RegExp][] = [
  ["salud", /receta|turno m(é|e)dico|tu turno|consulta m(é|e)dica|resultados? de (tus )?(an(á|a)lisis|estudios)|farmacia|prepaga|cobertura m(é|e)dica/i],
  ["finanzas", /resumen de (tu )?(cuenta|tarjeta)|transferencia|plazo fijo|extracto|cuota|pr(é|e)stamo|tu tarjeta|movimientos|saldo|cvu|cbu/i],
  ["hogar", /tu factura (de|del) (internet|cable|tel(é|e)fono|luz|gas)|servicio t(é|e)cnico|corte programado|tu plan (de )?(internet|m(ó|o)vil)|velocidad|fibra/i],
  ["entretenimiento", /temporada|battle pass|pase de batalla|nuevo episodio|estreno|partida|torneo|skins?|recompensas? del juego|wishlist|nuevo juego|playlist/i],
  ["viajes", /tu (vuelo|reserva|viaje)|check-?in|tarjeta de embarque|boarding pass|millas|itinerario|tu estad(í|i)a|alquiler de auto/i],
  ["educacion", /tu curso|clase|certificado|inscripci(ó|o)n|cursada|examen|lecci(ó|o)n|bootcamp|webinar/i],
  ["compras", /tu (pedido|compra|carrito)|env(í|i)o|lleg(ó|o) tu|ofertas? (de|del)|cup(ó|o)n|descuento|devoluci(ó|o)n/i],
];

/** Elige la categoría con más pistas en los asuntos, si hay al menos 2 (una sola puede ser casualidad). */
export function categoriaPorPistas(pistas: Partial<Record<Categoria, number>> | undefined): Categoria | null {
  if (!pistas) return null;
  const [mejor] = (Object.entries(pistas) as [Categoria, number][]).sort((a, b) => b[1] - a[1]);
  return mejor && mejor[1] >= 2 ? mejor[0] : null;
}

/** Marcas de 5+ letras (las cortas como "flow" o "modo" darían falsos positivos), de la más larga a la más corta: para encontrarlas dentro de dominios como "sheinnotice". */
const MARCAS_LARGAS = Object.keys(MARCAS).filter((m) => m.length >= 5).sort((a, b) => b.length - a.length);

export function categoriaPorNombre(dominio: string, nombres: string[]): Categoria | null {
  const marca = dominio.split(".")[0].replace(/-/g, "");
  if (MARCAS[marca]) return MARCAS[marca];
  // "sheinnotice", "mailgalicia", "info-farmacity": la marca va al principio o al final.
  const contenida = MARCAS_LARGAS.find((m) => contieneMarca(marca, m));
  if (contenida) return MARCAS[contenida];
  const texto = `${dominio} ${nombres.join(" ")}`.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  return PALABRAS_NOMBRE.find(([, re]) => re.test(texto))?.[0] ?? null;
}
