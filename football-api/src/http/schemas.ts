import { z } from "zod";
import { POSICIONES, TIPOS_EVENTO } from "../domain/types";

export const objectId = z.string().regex(/^[0-9a-fA-F]{24}$/, "Id invalido");
export const nombre = z.string().trim().min(1, "Nombre requerido").max(120);
export const idsBuscarSchema = z.object({ ids: z.array(objectId).max(100, "Maximo 100 ids") });

export const roleSchema = z.enum(["admin_partidos", "admin_usuarios"]);
export const loginSchema = z.object({ username: z.string().min(1), password: z.string().min(1) });

export const userCreateSchema = z.object({
  username: nombre,
  password: z.string().min(4, "Minimo 4 caracteres"),
  role: roleSchema,
});
export const userPatchSchema = z.object({
  username: nombre.optional(),
  password: z.string().min(4).optional(),
  role: roleSchema.optional(),
});

export const ligaSchema = z.object({
  nombre: nombre,
  formato: z.enum(["liga", "copa"]),
  idaVuelta: z.boolean().optional(),
});
export const ligaPatchSchema = ligaSchema.partial();

export const nombreSchema = z.object({ nombre });

export const posicionSchema = z.object({
  posicion: z.enum(POSICIONES),
  evaluacion: z.number(),
});
export const jugadorUpdateSchema = z.object({ nombre, posiciones: z.array(posicionSchema) });
export const jugadorPatchSchema = z.object({ nombre: nombre.optional(), posiciones: z.array(posicionSchema).optional() });

export const partidoCreateSchema = z.object({
  ligaId: objectId,
  localId: objectId,
  visitaId: objectId,
  fecha: z.string().datetime({ offset: true }),
  fase: z.string().max(120).optional(),
  idaDe: objectId.nullable().optional(),
});
export const partidoPatchSchema = z.object({
  fecha: z.string().datetime({ offset: true }).optional(),
  fase: z.string().max(120).optional(),
  idaDe: objectId.nullable().optional(),
  penalesLocal: z.number().int().min(0).nullable().optional(),
  penalesVisita: z.number().int().min(0).nullable().optional(),
  clasificadoId: objectId.nullable().optional(),
});
export const estadoSchema = z.object({ estado: z.enum(["programado", "en_juego", "finalizado", "suspendido"]) });
export const pausaSchema = z.object({ pausada: z.boolean() });

export const convocatoriaSchema = z.object({ jugadorId: objectId, equipoId: objectId });
export const convocatoriaLoteSchema = z.object({ equipoId: objectId, jugadorIds: z.array(objectId).min(1, "Al menos un jugador").max(30, "Maximo 30 jugadores por lote") });
export const convocatoriaBodySchema = z.union([convocatoriaSchema, convocatoriaLoteSchema]);
export const convocatoriaReemplazoSchema = z.object({
  convocatorias: z.array(convocatoriaSchema).max(60, "Maximo 60 convocatorias").refine(
    (lista) => new Set(lista.map((c) => c.jugadorId)).size === lista.length,
    "Un jugador no puede aparecer dos veces",
  ),
});
export const convocatoriaPatchSchema = z.object({ estado: z.enum(["convocado", "ausente"]) });

export const eventoSchema = z.object({
  /** null/omitido solo para equipos sin convocatoria (solo marcador). */
  jugadorId: objectId.nullable().optional(),
  equipoId: objectId,
  tipo: z.enum(TIPOS_EVENTO),
  minuto: z.number().int().min(0).nullable().optional(),
  metadata: z.unknown().optional(),
});
export const eventoPatchSchema = eventoSchema.partial();

export const mvpSchema = z.object({ jugadorId: objectId.nullable() });

export const estadisticasJugadoresSchema = z.object({
  ids: z.array(objectId).max(100, "Maximo 100 ids").default([]),
  ligaIds: z.array(objectId).max(100, "Maximo 100 ligas").optional(),
  desde: z.string().optional(),
  hasta: z.string().optional(),
  equipoId: objectId.optional(),
  partidoId: objectId.optional(),
});
