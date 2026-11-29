/** Cómo se ven los botones Desuscribir / Pedir borrado según lo que ya se hizo con cada empresa. */
import type { Nodo } from "../modelo/arbol";
import { corta, QUE_PASA, type EstadoBorrado, type PlanBaja } from "../modelo/poda";

/** Cómo se ve el botón de cada acción según lo que ya se hizo. */
export interface EstadoBoton {
  texto: string;
  habilitado: boolean;
  detalle: string | null;
  aviso?: boolean;
}

export function botonBaja(nodo: Nodo | undefined, plan: PlanBaja): EstadoBoton {
  const b = nodo?.baja ?? { tipo: "ninguna" as const };
  switch (b.tipo) {
    case "esperando":
      return { texto: `✓ Baja ${corta(b.fecha)}`, habilitado: false, detalle: `Esperando: tienen hasta el ${corta(b.vence)} para cumplir. Se verifica en tu próximo escaneo.` };
    case "verificada":
      return { texto: "✓ Desuscripta", habilitado: false, detalle: b.detalle };
    case "sigue_escribiendo":
    case "resuscripcion":
      return plan.metodo === "ninguno"
        ? { texto: "Sin baja", habilitado: false, detalle: b.detalle, aviso: true }
        : { texto: "Desuscribir de nuevo", habilitado: true, detalle: b.detalle, aviso: true };
    case "ninguna":
      return plan.metodo === "ninguno"
        ? { texto: "Sin baja", habilitado: false, detalle: QUE_PASA.ninguno.largo }
        : { texto: "Desuscribir", habilitado: true, detalle: null };
  }
}

export function botonBorrado(e: EstadoBorrado, retencion: string | null): EstadoBoton {
  if (retencion) return { texto: "No se puede", habilitado: false, detalle: `La ley obliga a guardarlos: ${retencion}` };
  switch (e.tipo) {
    case "enviado":
      return { texto: `✓ Carta ${corta(e.fecha)}`, habilitado: false, detalle: e.vence ? `Tienen hasta el ${corta(e.vence)} para responder.` : "Pedido enviado." };
    case "confirmado":
      return { texto: "✓ Borrado", habilitado: false, detalle: "La empresa confirmó que borró tus datos." };
    case "rebotado":
      return { texto: "Probar otra dirección", habilitado: true, detalle: `La carta a ${e.para} rebotó: esa dirección no existe.`, aviso: true };
    case "respondio":
      return { texto: `✉ Respondió ${corta(e.cuando)}`, habilitado: false, detalle: `${e.posible ? "Posible respuesta" : "Respondió"} el ${corta(e.cuando)}: abrí la empresa para ver qué dijo.`, aviso: true };
    case "vencido":
      return { texto: "Reclamar de nuevo", habilitado: true, detalle: `No respondió la carta del ${corta(e.fecha)} a tiempo.`, aviso: true };
    case "rechazado":
      return { texto: "Reclamar de nuevo", habilitado: true, detalle: "La empresa rechazó el pedido.", aviso: true };
    case "ninguno":
      return { texto: "Pedir borrado", habilitado: true, detalle: null };
  }
}

export const plural = (n: number, uno: string, varios: string) => `${n} ${n === 1 ? uno : varios}`;
