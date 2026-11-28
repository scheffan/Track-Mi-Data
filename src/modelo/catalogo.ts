/**
 * Carga y valida el catálogo público y el dataset ficticio de la demo.
 * Si algún JSON no respeta el contrato, la app falla al arrancar (y los tests también).
 */
import { z } from "zod";
import { DatosUsuario, Entidad, Plantilla } from "./esquemas";
import entidadesJson from "../datos/catalogo/entidades.json";
import plantillasJson from "../datos/catalogo/plantillas.json";
import entidadesFicticiasJson from "../datos/ficticio/entidades-ficticias.json";
import datasetFicticioJson from "../datos/ficticio/dataset.json";

export interface Catalogo {
  entidades: Entidad[];
  plantillas: Plantilla[];
}

export function cargarCatalogo(incluirFicticias = false): Catalogo {
  const entidades = z.array(Entidad).parse(entidadesJson);
  const ficticias = incluirFicticias ? z.array(Entidad).parse(entidadesFicticiasJson) : [];
  return {
    entidades: [...entidades, ...ficticias],
    plantillas: z.array(Plantilla).parse(plantillasJson),
  };
}

export function cargarDatasetFicticio(): DatosUsuario {
  return DatosUsuario.parse(datasetFicticioJson);
}
