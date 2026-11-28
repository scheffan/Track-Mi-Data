/**
 * Completa plantillas legales en el navegador. Los datos del usuario
 * nunca se mandan a un servidor ni a una IA para armar la carta.
 */
import type { Plantilla, VariablePlantilla } from "./esquemas";

const PATRON = /\{\{([a-z_]+)\}\}/g;

export type Valores = Partial<Record<VariablePlantilla, string>>;

export interface CartaGenerada {
  asunto: string;
  cuerpo: string;
  /** Variables requeridas que no se completaron (quedan como {{variable}} en el texto). */
  faltantes: VariablePlantilla[];
}

/** Variables que aparecen en el texto de la plantilla. */
export function variablesUsadas(p: Plantilla): string[] {
  const texto = `${p.asunto}\n${p.cuerpo}`;
  return [...new Set([...texto.matchAll(PATRON)].map((m) => m[1]))];
}

export function generarCarta(p: Plantilla, valores: Valores): CartaGenerada {
  const reemplazar = (texto: string) =>
    texto.replace(PATRON, (original, nombre: string) => {
      const valor = valores[nombre as VariablePlantilla];
      return valor && valor.trim() !== "" ? valor : original;
    });

  const faltantes = p.variables_requeridas.filter(
    (v) => !valores[v] || valores[v]!.trim() === "",
  );

  return { asunto: reemplazar(p.asunto), cuerpo: reemplazar(p.cuerpo), faltantes };
}

/**
 * Calcula la fecha de vencimiento de un pedido.
 * Días hábiles: saltea sábados y domingos (los feriados todavía no se descuentan).
 */
export function calcularVencimiento(
  fechaEnvio: string,
  dias: number,
  tipo: "habiles" | "corridos",
): string {
  const fecha = new Date(`${fechaEnvio}T12:00:00Z`);
  if (tipo === "corridos") {
    fecha.setUTCDate(fecha.getUTCDate() + dias);
  } else {
    let restantes = dias;
    while (restantes > 0) {
      fecha.setUTCDate(fecha.getUTCDate() + 1);
      const dia = fecha.getUTCDay();
      if (dia !== 0 && dia !== 6) restantes--;
    }
  }
  return fecha.toISOString().slice(0, 10);
}
