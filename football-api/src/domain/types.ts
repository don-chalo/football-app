export type EstadoPartido = "programado" | "en_juego" | "finalizado" | "suspendido";
export const ESTADOS: EstadoPartido[] = ["programado", "en_juego", "finalizado", "suspendido"];

export const TIPOS_EVENTO = ["gol", "autogol", "penal", "amarilla", "roja"] as const;
export type TipoEvento = (typeof TIPOS_EVENTO)[number];

export type EstadoConvocatoria = "convocado" | "ausente";

/** Posiciones de juego (HU-POS-01): lista cerrada. */
export const POSICIONES = ["arquero", "defensa", "mediocampista", "delantero"] as const;
export type Posicion = (typeof POSICIONES)[number];

export const POSICION_NOMBRE: Record<Posicion, string> = {
  arquero: "Arquero",
  defensa: "Defensa",
  mediocampista: "Mediocampista",
  delantero: "Delantero",
};

export interface PosicionJugador {
  posicion: Posicion;
  evaluacion: number;
}

export interface EventoBase {
  /** null: evento de equipo sin jugador (solo marcador, HU-SMR-01). */
  jugadorId: string | null;
  equipoId: string;
  tipo: TipoEvento;
}

export interface PartidoBase {
  id: string;
  ligaId: string;
  localId: string;
  visitaId: string;
  fecha: Date;
  estado: EstadoPartido;
  /** MVP del partido (HU-MVP-01). Opcional: sin MVP o no cargado. */
  mvpJugadorId?: string | null;
  eventos: EventoBase[];
}

export interface ConvocatoriaBase {
  partidoId: string;
  jugadorId: string;
  equipoId: string;
  estado: EstadoConvocatoria;
}
