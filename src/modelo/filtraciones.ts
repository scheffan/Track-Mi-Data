/**
 * Filtraciones conocidas (lista pública de Have I Been Pwned, CC BY 4.0).
 * Solo se baja si tocás "Buscar filtraciones": HIBP ve tu IP, pero no tu mail ni tus empresas.
 * La lista queda guardada en tu navegador y se cruza acá con las empresas de tu árbol.
 */
import type { Arbol } from "./arbol";

export interface Filtracion {
  /** Nombre en HIBP: arma el enlace a su ficha. */
  id: string;
  titulo: string;
  dominio: string;
  /** AAAA-MM-DD */
  fecha: string;
  cuentas: number;
  /** Tipos de datos expuestos, en castellano cuando los conocemos. */
  datos: string[];
  verificada: boolean;
  /** Se filtraron contraseñas, tarjetas, documentos o similares. */
  grave: boolean;
}

export type FilaFiltracion = [string, string, string, string, number, string[], number];

const DATOS: Record<string, string> = {
  "Email addresses": "mails",
  Passwords: "contraseñas",
  "Password hints": "pistas de contraseña",
  Usernames: "usuarios",
  Names: "nombres",
  "Phone numbers": "teléfonos",
  "Physical addresses": "direcciones",
  "Dates of birth": "fechas de nacimiento",
  "IP addresses": "direcciones IP",
  Genders: "género",
  "Geographic locations": "ubicación",
  "Credit cards": "tarjetas de crédito",
  "Partial credit card data": "datos parciales de tarjetas",
  "Bank account numbers": "cuentas bancarias",
  "Government issued IDs": "documentos de identidad",
  "Passport numbers": "pasaportes",
  "Security questions and answers": "preguntas de seguridad",
  Purchases: "compras",
  "Payment histories": "historial de pagos",
  "Device information": "datos del dispositivo",
  "Social media profiles": "perfiles en redes",
  "Job titles": "cargos",
  Employers: "empleadores",
  "Auth tokens": "tokens de sesión",
  "Website activity": "actividad en el sitio",
  "Browser user agent details": "datos del navegador",
  "Spoken languages": "idiomas",
  "Education levels": "nivel educativo",
  "Income levels": "ingresos",
  "Marital statuses": "estado civil",
  "Private messages": "mensajes privados",
  Avatars: "fotos de perfil",
  Photos: "fotos",
  "Time zones": "zona horaria",
  "Biometric data": "datos biométricos",
  "Health insurance information": "datos de cobertura médica",
  "Physical attributes": "rasgos físicos",
  Salutations: "tratamiento (Sr./Sra.)",
};

/** Lo que permite entrar a tu cuenta, robarte plata o suplantarte. */
const GRAVES = new Set([
  "Passwords", "Password hints", "Credit cards", "Partial credit card data", "Bank account numbers",
  "Government issued IDs", "Passport numbers", "Security questions and answers", "Auth tokens", "Biometric data",
]);

export const traducirDato = (d: string) => DATOS[d] ?? d.toLowerCase();

export function aFiltracion([id, titulo, dominio, fecha, cuentas, datos, verificada]: FilaFiltracion): Filtracion {
  return { id, titulo, dominio, fecha, cuentas, datos: datos.map(traducirDato), verificada: verificada === 1, grave: datos.some((d) => GRAVES.has(d)) };
}

/** Agrupa por dominio: una empresa puede tener varias filtraciones (la más reciente primero). */
export function agruparPorDominio(filas: FilaFiltracion[]): [string[], Filtracion[]][] {
  const grupos = new Map<string, Filtracion[]>();
  for (const f of filas.map(aFiltracion)) grupos.set(f.dominio, [...(grupos.get(f.dominio) ?? []), f]);
  return [...grupos].map(([d, fs]) => [[d], fs.sort((a, b) => b.fecha.localeCompare(a.fecha))]);
}

/** Puntos que suma una filtración conocida a la prioridad (los mismos que una filtración propia). */
export const EXTRA_FILTRACION = 8;

/**
 * Sube la prioridad de las empresas que tuvieron una filtración conocida y recalcula la de sus
 * ramas gruesas. No toca el árbol original.
 */
export function aplicarFiltraciones(arbol: Arbol, tieneFiltracion: (dominio: string) => boolean): Arbol {
  const filtradas = new Set(arbol.nodos.filter((n) => n.nivel === "rama" && n.dominio && tieneFiltracion(n.dominio)).map((n) => n.id));
  if (!filtradas.size) return arbol;
  const nodos = arbol.nodos.map((n) => (filtradas.has(n.id) ? { ...n, prioridad: n.prioridad + EXTRA_FILTRACION } : n));
  const porId = new Map(nodos.map((n) => [n.id, n]));
  return {
    ...arbol,
    nodos: nodos.map((n) =>
      n.nivel === "grupo" && n.ramas.some((id) => filtradas.has(id))
        ? { ...n, prioridad: Math.max(n.prioridad, ...n.ramas.map((id) => porId.get(id)?.prioridad ?? 0)) }
        : n,
    ),
  };
}

export const URL_API_HIBP = "https://haveibeenpwned.com/api/v3/breaches";

interface BrechaHibp {
  Name: string;
  Title: string;
  Domain: string;
  BreachDate: string;
  PwnCount: number;
  DataClasses: string[];
  IsVerified: boolean;
  IsFabricated?: boolean;
  IsSensitive?: boolean;
  IsSpamList?: boolean;
  IsMalware?: boolean;
  IsStealerLog?: boolean;
}

/**
 * Convierte la respuesta de HIBP a filas compactas. Sin dominio no se puede cruzar con tu árbol;
 * las inventadas, las listas de spam, las de malware y las sensibles (sitios para adultos y similares) quedan afuera.
 */
export function filasDesdeHibp(lista: BrechaHibp[]): FilaFiltracion[] {
  return lista
    .filter((b) => b.Domain && !b.IsFabricated && !b.IsSpamList && !b.IsMalware && !b.IsSensitive && !b.IsStealerLog)
    .map((b) => [b.Name, b.Title, b.Domain.toLowerCase(), b.BreachDate, b.PwnCount, b.DataClasses ?? [], b.IsVerified ? 1 : 0]);
}

export interface ListaFiltraciones {
  /** AAAA-MM-DD en que la bajaste. */
  bajada: string;
  filas: FilaFiltracion[];
}

const CLAVE = "track-mi-data:filtraciones";

export function leerFiltracionesGuardadas(): ListaFiltraciones | null {
  try {
    const t = localStorage.getItem(CLAVE);
    return t ? (JSON.parse(t) as ListaFiltraciones) : null;
  } catch {
    return null;
  }
}

/** Baja la lista pública de HIBP desde tu navegador y la guarda ahí. */
export async function bajarFiltraciones(hoy: string): Promise<ListaFiltraciones> {
  let r: Response;
  try {
    r = await fetch(URL_API_HIBP);
  } catch {
    throw new Error("No se pudo conectar con Have I Been Pwned (puede que no acepte pedidos desde otros sitios). Probá más tarde.");
  }
  if (!r.ok) throw new Error(`Have I Been Pwned respondió ${r.status}. Probá más tarde.`);
  const lista: ListaFiltraciones = { bajada: hoy, filas: filasDesdeHibp((await r.json()) as BrechaHibp[]) };
  try {
    localStorage.setItem(CLAVE, JSON.stringify(lista));
  } catch {
    // Sin espacio o en modo privado: se usa igual en esta sesión.
  }
  return lista;
}

export const enlaceHibp = (id: string) => `https://haveibeenpwned.com/Breach/${encodeURIComponent(id)}`;
/** Para revisar tu propio mail: lo escribís vos en su sitio; Track-Mi-Data no lo manda. */
export const URL_HIBP = "https://haveibeenpwned.com/";
