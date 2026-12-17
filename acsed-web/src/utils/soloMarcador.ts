import type { Convocatoria, EstadoPartido, Evento } from "../api/types";

/**
 * HU-SMR-01: un equipo es "solo marcador" si el partido ya inició (en_juego/finalizado)
 * y el equipo no tiene ninguna convocatoria. El backend congela esta condición al iniciar.
 */
export function esSoloMarcador(estado: EstadoPartido, convocatorias: Convocatoria[], equipoId: string): boolean {
  if (estado !== "en_juego" && estado !== "finalizado") return false;
  return !convocatorias.some((c) => c.equipoId === equipoId);
}

/** Goles de un equipo: sus goles/penales más los autogoles del rival (un autogol suma al rival). */
export function golesDeEquipo(eventos: Evento[], equipoId: string, localId: string, visitaId: string): number {
  const rival = equipoId === localId ? visitaId : localId;
  let total = 0;
  for (const e of eventos) {
    if ((e.tipo === "gol" || e.tipo === "penal") && e.equipoId === equipoId) total += 1;
    else if (e.tipo === "autogol" && e.equipoId === rival) total += 1;
  }
  return total;
}
