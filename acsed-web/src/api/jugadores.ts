import type { HttpClient } from "./http";
import type { BulkResult, Jugador, PosicionJugador } from "./types";

export interface JugadoresService {
  listar: () => Promise<Jugador[]>;
  buscar: (ids: string[]) => Promise<Jugador[]>;
  crear: (nombre: string) => Promise<Jugador>;
  crearVarios: (nombres: string[]) => Promise<BulkResult>;
  borrar: (id: string) => Promise<void>;
  actualizar: (id: string, data: { nombre: string; posiciones: PosicionJugador[] }) => Promise<Jugador>;
}

export function createJugadoresService(http: HttpClient): JugadoresService {
  return {
    listar: () => http.get<Jugador[]>("/jugadores"),
    buscar: (ids) => http.post<Jugador[]>("/jugadores/buscar", { ids }),
    crear: (nombre) => http.post<Jugador>("/jugadores", { nombre }),
    crearVarios: (nombres) => http.post<BulkResult>("/jugadores/bulk", { nombres }),
    borrar: (id) => http.del(`/jugadores/${id}`),
    actualizar: (id, data) => http.put<Jugador>(`/jugadores/${id}`, data),
  };
}
