export interface CreatedBy {
  userId: string;
  username: string;
}

export type Role = "admin_partidos" | "admin_usuarios";
export type Formato = "liga" | "copa";
export type EstadoPartido = "programado" | "en_juego" | "finalizado" | "suspendido";
export type TipoEvento = "gol" | "autogol" | "penal" | "amarilla" | "roja";

export interface PublicUser {
  id: string;
  username: string;
  role: Role;
}

export interface LoginResponse {
  token: string;
  user: PublicUser;
  misLigas: string[];
}

export interface Liga {
  id: string;
  nombre: string;
  formato: Formato;
  idaVuelta: boolean;
  createdBy: CreatedBy | null;
  createdAt: string | null;
}

export interface Equipo {
  id: string;
  nombre: string;
}

export type Posicion = "arquero" | "defensa" | "mediocampista" | "delantero";

export interface PosicionJugador {
  posicion: Posicion;
  evaluacion: number;
}

/** Posiciones (HU-POS-01) en orden de visualización: Delantero, Mediocampista, Defensa, Arquero. */
export const POSICIONES: Array<{ posicion: Posicion; nombre: string; abreviatura: string }> = [
  { posicion: "delantero", nombre: "Delantero", abreviatura: "DEL" },
  { posicion: "mediocampista", nombre: "Mediocampista", abreviatura: "MC" },
  { posicion: "defensa", nombre: "Defensa", abreviatura: "DEF" },
  { posicion: "arquero", nombre: "Arquero", abreviatura: "ARQ" },
];

export interface Jugador {
  id: string;
  nombre: string;
  posiciones: PosicionJugador[];
}

export interface Convocatoria {
  id: string;
  partidoId: string;
  jugadorId: string;
  equipoId: string;
  estado: "convocado" | "ausente";
  createdBy: CreatedBy | null;
  createdAt: string | null;
}

export interface Evento {
  id: string;
  partidoId: string;
  /** null: evento de equipo sin jugador (solo marcador, HU-SMR-01). */
  jugadorId: string | null;
  equipoId: string;
  tipo: TipoEvento;
  minuto: number | null;
  createdBy: CreatedBy | null;
  createdAt: string | null;
}

export interface PartidoDetalle {
  id: string;
  ligaId: string;
  localId: string;
  visitaId: string;
  fecha: string;
  estado: EstadoPartido;
  fase: string;
  idaDe: string | null;
  penalesLocal: number | null;
  penalesVisita: number | null;
  clasificadoId: string | null;
  inicioEn: string | null;
  pausaDesde: string | null;
  pausaAcumSeg: number;
  finEn: string | null;
  mvpJugadorId: string | null;
  createdBy: CreatedBy | null;
  createdAt: string | null;
  marcador: { local: number; visita: number };
  convocatorias: Convocatoria[];
  eventos: Evento[];
}

export interface FilaEquipo {
  equipoId: string;
  nombre: string;
  pj: number;
  pg: number;
  pe: number;
  pp: number;
  gf: number;
  gc: number;
  dif: number;
  pts: number;
  pctGf: number | null;
  pctGc: number | null;
  racha: LetraResultado[];
}

export type LetraResultado = "G" | "E" | "P";

export interface FilaJugador {
  jugadorId: string;
  nombre: string;
  pj: number;
  pg: number;
  pe: number;
  pp: number;
  goles: number;
  autogoles: number;
  amarillas: number;
  rojas: number;
  convocados: number;
  ausentes: number;
  inasistencia: number;
  promedioGoles: number | null;
  pctGf: number | null;
  pctGc: number | null;
  mvp: number;
  rachaGoles: number;
  racha: LetraResultado[];
}

export interface Historial {
  equipoA: string;
  equipoB: string;
  pj: number;
  ganA: number;
  emp: number;
  ganB: number;
  gfA: number;
  gfB: number;
  partidos: Array<{ partidoId: string; golesA: number; golesB: number }>;
}

export interface Asignacion {
  id: string;
  userId: string;
  ligaId: string;
}

export interface BulkResult {
  creados: Jugador[];
  errores: Array<{ nombre: string; motivo: string }>;
}
