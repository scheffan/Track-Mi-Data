/**
 * Contrato de datos de Track-Mi-Data.
 *
 * Dos capas:
 * - Catálogo (público, sin datos personales): Entidad y Plantilla.
 * - Datos del usuario (privados, solo en su navegador): Identificador, Hallazgo, Flujo y Acción.
 *
 * Todo lo que entra a la app se valida contra estos esquemas.
 */
import { z } from "zod";

// ---------- Valores comunes ----------

export const Categoria = z.enum([
  "broker", // data brokers y buscadores de personas
  "red_social",
  "cuenta_vieja", // tiendas, foros, apps que ya no usás
  "articulo", // noticias, menciones y resultados de búsqueda
  "servicio", // servicios que usás a propósito (raíces)
  "finanzas", // bancos, billeteras, informes crediticios
  "compras", // tiendas online, supermercados, delivery
  "salud", // farmacias, prepagas, clínicas: datos sensibles (Ley 25.326, art. 2)
  "hogar", // internet, telefonía, cable, luz, gas, agua
  "entretenimiento", // juegos, streaming, música
  "viajes", // aerolíneas, millas, transporte, alojamiento
  "educacion", // cursos, universidades, plataformas de aprendizaje
  "estado", // organismos públicos
  "laboral", // procesos de selección, bolsas de trabajo
  "suscripcion", // newsletters y promociones
  "desconocida", // detectada en tu correo, todavía sin clasificar
]);
export type Categoria = z.infer<typeof Categoria>;

export const Jurisdiccion = z.enum([
  "AR_25326", // Argentina, Ley 25.326
  "UE_GDPR", // Unión Europea, Reglamento General de Protección de Datos
  "US_CCPA", // California (solo residentes)
  "TR_KVKK", // Turquía, Ley 6698
]);
export type Jurisdiccion = z.infer<typeof Jurisdiccion>;

export const TipoAccion = z.enum([
  "baja_newsletter",
  "reclamo_supresion",
  "opt_out_broker",
  "cierre_cuenta",
  "cambio_password",
  "activar_2fa",
  "no_llame",
  "tapar_resultado",
]);
export type TipoAccion = z.infer<typeof TipoAccion>;

export const DatoExpuesto = z.enum([
  "nombre",
  "email",
  "telefono",
  "direccion",
  "dni",
  "fecha_nacimiento",
  "password",
  "historial_compras",
  "ubicacion",
  "foto",
  "datos_financieros",
  "publicaciones",
  "cv", // currículum y datos laborales
  // Biométricos: no se pueden cambiar como una contraseña.
  "rostro",
  "huella",
  "iris",
  "voz",
]);
export type DatoExpuesto = z.infer<typeof DatoExpuesto>;

const id = z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, "id en kebab-case");
const fecha = z.iso.date(); // AAAA-MM-DD

// ---------- Catálogo (público) ----------

export const RetencionLegal = z.object({
  aplica: z.boolean(),
  motivo: z.string().optional(),
  /** Años que la ley permite o exige conservar el dato. null = depende del caso. */
  plazo_anios: z.number().positive().nullable().optional(),
  referencia: z.string().optional(),
});

export const Entidad = z
  .object({
    id,
    nombre: z.string().min(1),
    categoria: Categoria,
    dominio: z.string().min(3),
    pais: z.string().length(2), // ISO 3166-1 alfa-2
    contacto_baja: z.string().nullable(), // mail, formulario o página; null = a investigar
    url_borrado: z.url().nullable(),
    dificultad: z.enum(["facil", "media", "dificil", "imposible", "desconocida"]),
    pasos_borrado: z.array(z.string()).default([]),
    jurisdicciones: z.array(Jurisdiccion).min(1),
    retencion_legal: RetencionLegal,
    fuente: z.enum(["manual", "jdm", "ia_revisada", "detectada"]),
    /** false hasta que una persona verifique URLs y pasos. */
    verificado: z.boolean(),
    /** Otros dominios desde los que escribe la misma empresa (ej. bancogalicia.com.ar además de galicia.ar). */
    otros_dominios: z.array(z.string()).optional(),
    /** Canales oficiales para ejercer los derechos de la Ley 25.326, según su política de privacidad. */
    canales: z
      .array(
        z.object({
          tipo: z.enum(["mail", "formulario", "sucursal", "telefono", "postal", "app"]),
          valor: z.string(),
          nota: z.string().optional(),
        }),
      )
      .optional(),
    /** Página oficial de donde sale el canal, y cuándo se revisó. */
    fuente_url: z.url().optional(),
    verificado_el: z.string().optional(),
  })
  .refine((e) => !e.retencion_legal.aplica || !!e.retencion_legal.motivo, {
    message: "Si hay retención legal, el motivo es obligatorio",
    path: ["retencion_legal", "motivo"],
  });
export type Entidad = z.infer<typeof Entidad>;

/** Variables que una plantilla puede usar. Se completan solo en el navegador. */
export const VariablePlantilla = z.enum([
  "nombre",
  "email",
  "telefono",
  "direccion",
  "dni",
  "empresa",
  "fecha",
  "datos_expuestos",
]);
export type VariablePlantilla = z.infer<typeof VariablePlantilla>;

export const Plantilla = z.object({
  id,
  jurisdiccion: Jurisdiccion,
  tipo_accion: TipoAccion,
  idioma: z.enum(["es", "en"]),
  asunto: z.string().min(1),
  cuerpo: z.string().min(50),
  variables_requeridas: z.array(VariablePlantilla).min(1),
  plazo_respuesta_dias: z.number().int().positive(),
  tipo_plazo: z.enum(["habiles", "corridos"]),
  referencias_legales: z.array(z.string()).min(1),
  /** Las plantillas son borradores hasta que un abogado las revise. */
  revisada_por_abogado: z.boolean(),
});
export type Plantilla = z.infer<typeof Plantilla>;

// ---------- Datos del usuario (privados) ----------

export const Identificador = z.object({
  id,
  tipo: z.enum(["email", "telefono", "usuario", "nombre"]),
  valor: z.string().min(1),
  /** Se marca true cuando el usuario demostró que es suyo (código al mail o teléfono). */
  verificado: z.boolean(),
});
export type Identificador = z.infer<typeof Identificador>;

export const Origen = z.enum([
  "consentido", // se lo diste a propósito → raíz
  "cedido", // llegó por terceros → hoja
  "filtracion", // apareció en una filtración → hoja
  "publicado", // está publicado (artículo, resultado de búsqueda) → hoja
]);
export type Origen = z.infer<typeof Origen>;

/** Tipo de relación con la empresa, deducido de los mails. */
export const Relacion = z.enum(["cuenta", "compras", "suscripcion", "seguridad", "laboral"]);
export type Relacion = z.infer<typeof Relacion>;

export const Hallazgo = z.object({
  id,
  identificador_id: id,
  entidad_id: id,
  origen: Origen,
  fuente_deteccion: z.enum(["correo", "hibp", "busqueda", "manual"]),
  datos_expuestos: z.array(DatoExpuesto).min(1),
  fecha_deteccion: fecha,
  confianza: z.enum(["alta", "media", "baja"]),
  nota: z.string().optional(),
  relaciones: z.array(Relacion).optional(),
  /** Fecha del último mail: una cuenta sin actividad hace años es candidata a borrar. */
  ultima_actividad: fecha.optional(),
});
export type Hallazgo = z.infer<typeof Hallazgo>;

export const Flujo = z
  .object({
    id,
    entidad_origen_id: id,
    entidad_destino_id: id,
    certeza: z.enum(["confirmado", "probable"]),
    evidencia: z.string().optional(),
  })
  .refine((f) => f.entidad_origen_id !== f.entidad_destino_id, {
    message: "Un flujo no puede ir de una entidad a sí misma",
  })
  .refine((f) => f.certeza !== "confirmado" || !!f.evidencia, {
    message: "Un flujo confirmado necesita evidencia",
    path: ["evidencia"],
  });
export type Flujo = z.infer<typeof Flujo>;

export const EstadoAccion = z.enum(["pendiente", "enviado", "vencido", "resuelto", "rechazado"]);
export type EstadoAccion = z.infer<typeof EstadoAccion>;

export const Accion = z
  .object({
    id,
    hallazgo_id: id,
    tipo: TipoAccion,
    jurisdiccion: Jurisdiccion.nullable(),
    plantilla_id: id.nullable(),
    /** Qué datos se piden borrar. Sin este campo, la acción abarca todos los datos del hallazgo. */
    datos: z.array(DatoExpuesto).min(1).optional(),
    estado: EstadoAccion,
    fecha_envio: fecha.nullable(),
    vence_el: fecha.nullable(),
    respuesta: z.string().optional(),
    /** Por qué venció una baja: siguió mandando publicidad o te volviste a suscribir. Lo calcula el escaneo. */
    motivo: z.enum(["sigue_escribiendo", "resuscripcion"]).optional(),
    /** Código único que va en el asunto de la carta ([TMD-XXXXX]): permite encontrarla en tus Enviados y sus respuestas. */
    codigo: z.string().optional(),
    /** Fecha de la respuesta de la empresa detectada en el escaneo (no leemos el contenido). */
    respondio: z.string().optional(),
    /** La respuesta se detectó por el asunto (sin el código): puede no ser la respuesta a la carta. */
    respuesta_posible: z.boolean().optional(),
    /** Hilo de Gmail de la carta, para abrir la respuesta. */
    hilo: z.string().optional(),
    /** La carta rebotó (la dirección no existe): fecha y a qué dirección. */
    rebote: z.string().optional(),
    rebote_a: z.string().optional(),
    /** Hasta qué fecha revisaste las respuestas (ej. "pide más datos": se sigue esperando). */
    revisada: z.string().optional(),
  })
  .refine((a) => a.estado === "pendiente" || a.fecha_envio !== null, {
    message: "Una acción enviada necesita fecha de envío",
    path: ["fecha_envio"],
  });
export type Accion = z.infer<typeof Accion>;

/** Lo que guarda el navegador del usuario (y lo que se exporta). */
export const DatosUsuario = z.object({
  version: z.literal(1),
  identificadores: z.array(Identificador),
  hallazgos: z.array(Hallazgo),
  flujos: z.array(Flujo),
  acciones: z.array(Accion),
});
export type DatosUsuario = z.infer<typeof DatosUsuario>;
