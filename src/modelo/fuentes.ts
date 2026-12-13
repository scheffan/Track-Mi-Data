/**
 * Bases abiertas integradas al catálogo (vienen dentro del sitio, no se consultan por internet):
 *  - datenanfragen/data (CC0): contacto de privacidad (mail o formulario) de miles de empresas.
 *  - JustDeleteMe (MIT): enlace directo para borrar la cuenta y qué tan difícil es.
 * Las filtraciones de Have I Been Pwned no vienen acá: se bajan solo si tocás el botón (ver filtraciones.ts).
 * Ver src/datos/fuentes/ATRIBUCION.md.
 */
import { contieneMarca, dominioBase, marca } from "../escaneo/dominios";
import { agruparPorDominio, type FilaFiltracion, type Filtracion } from "./filtraciones";

export interface ContactoPrivacidad {
  nombre: string;
  email: string;
  formulario: string;
  verificado: boolean;
  fuente: string;
}

export type Dificultad = "f" | "m" | "d" | "i";
export interface BorrarCuenta {
  nombre: string;
  url: string;
  dificultad: Dificultad;
  notas: string;
  email: string;
}

export const NOMBRE_DIFICULTAD: Record<Dificultad, string> = { f: "fácil", m: "intermedio", d: "difícil", i: "no se puede" };

export interface Indice<T> {
  porDominio: Map<string, T>;
  porMarca: Map<string, T>;
  marcasLargas: string[];
}

export interface Fuentes {
  contactos: Indice<ContactoPrivacidad>;
  cuentas: Indice<BorrarCuenta>;
}

type FilaContacto = [string, string, string, string, number, string[], string];
type FilaCuenta = [string, string[], string, Dificultad, string, string];

function indexar<T>(pares: [string[], T][]): Indice<T> {
  const porDominio = new Map<string, T>();
  const porMarca = new Map<string, T>();
  for (const [dominios, valor] of pares) {
    for (const d of dominios) {
      const base = dominioBase(d);
      if (!porDominio.has(d)) porDominio.set(d, valor);
      if (!porDominio.has(base)) porDominio.set(base, valor);
      const m = marca(base);
      if (m.length >= 3 && !porMarca.has(m)) porMarca.set(m, valor);
    }
  }
  return { porDominio, porMarca, marcasLargas: [...porMarca.keys()].filter((m) => m.length >= 5).sort((a, b) => b.length - a.length) };
}

export function armarFuentes(
  contactos: { empresas: FilaContacto[] },
  cuentas: { cuentas: FilaCuenta[] },
): Fuentes {
  return {
    contactos: indexar(
      contactos.empresas.map(([nombre, dominio, email, formulario, verificado, , fuente]) => [
        [dominio],
        { nombre, email, formulario, verificado: verificado === 1, fuente },
      ]),
    ),
    cuentas: indexar(cuentas.cuentas.map(([nombre, dominios, url, dificultad, notas, email]) => [dominios, { nombre, url, dificultad, notas, email }])),
  };
}

/**
 * Busca la empresa por su dominio: exacto → dominio base → marca → marca contenida
 * ("sheinnotice.com" encuentra a SHEIN), pero solo con afijos conocidos: "arenabreakout" NO es "arena(net)".
 */
export function buscar<T>(indice: Indice<T>, dominio: string): T | null {
  const d = dominio.toLowerCase();
  const base = dominioBase(d);
  const m = marca(base).replace(/-/g, "");
  return (
    indice.porDominio.get(d) ??
    indice.porDominio.get(base) ??
    indice.porMarca.get(m) ??
    (() => {
      const contenida = indice.marcasLargas.find((x) => contieneMarca(m, x));
      return contenida ? indice.porMarca.get(contenida)! : null;
    })()
  );
}

/** Filtraciones conocidas, indexadas por dominio (para buscarlas con buscarExacto). */
export const indexarFiltraciones = (filas: FilaFiltracion[]): Indice<Filtracion[]> => indexar(agruparPorDominio(filas));

/** Solo dominio exacto o su base: decir que una empresa tuvo una filtración exige no confundirla con otra. */
export function buscarExacto<T>(indice: Indice<T>, dominio: string): T | null {
  const d = dominio.toLowerCase();
  return indice.porDominio.get(d) ?? indice.porDominio.get(dominioBase(d)) ?? null;
}

/** Se cargan aparte (pesan ~1 MB sin comprimir): no demoran la primera pantalla. */
export async function cargarFuentes(): Promise<Fuentes> {
  const [c, j] = await Promise.all([
    import("../datos/fuentes/contactos.json"),
    import("../datos/fuentes/borrar-cuenta.json"),
  ]);
  return armarFuentes(
    c.default as unknown as { empresas: FilaContacto[] },
    j.default as unknown as { cuentas: FilaCuenta[] },
  );
}
