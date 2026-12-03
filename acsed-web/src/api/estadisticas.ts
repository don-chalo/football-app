import { conQuery, type HttpClient } from "./http";
import type { FilaEquipo, FilaJugador, Historial } from "./types";

export interface RangoFechas {
  desde: string;
  hasta: string;
}

export interface FiltrosJugadores extends Partial<RangoFechas> {
  ligaIds?: string[];
  equipoId?: string;
  partidoId?: string;
  jugadorIds?: string[];
}

export interface EstadisticasService {
  porEquipos: (rango: RangoFechas) => Promise<FilaEquipo[]>;
  porJugadores: (rango: RangoFechas) => Promise<FilaJugador[]>;
  porJugadoresFiltrados: (filtros: FiltrosJugadores) => Promise<FilaJugador[]>;
  porLigaEquipos: (ligaId: string) => Promise<FilaEquipo[]>;
  porLigaJugadores: (ligaId: string) => Promise<FilaJugador[]>;
  enfrentamiento: (equipoA: string, equipoB: string) => Promise<Historial>;
}

export function createEstadisticasService(http: HttpClient): EstadisticasService {
  const jugadores = (body: FiltrosJugadores) =>
    http.post<FilaJugador[]>("/estadisticas/jugadores", {
      ids: body.jugadorIds ?? [],
      ligaIds: body.ligaIds,
      desde: body.desde,
      hasta: body.hasta,
      equipoId: body.equipoId,
      partidoId: body.partidoId,
    });
  return {
    porEquipos: (rango) => http.get<FilaEquipo[]>(conQuery("/estadisticas/equipos", rango)),
    porJugadores: (rango) => jugadores(rango),
    porJugadoresFiltrados: (filtros) => jugadores(filtros),
    porLigaEquipos: (ligaId) => http.get<FilaEquipo[]>(conQuery("/estadisticas/equipos", { liga_ids: ligaId })),
    porLigaJugadores: (ligaId) => jugadores({ ligaIds: [ligaId] }),
    enfrentamiento: (equipoA, equipoB) =>
      http.get<Historial>(conQuery("/estadisticas/enfrentamientos", { equipo_a: equipoA, equipo_b: equipoB })),
  };
}
