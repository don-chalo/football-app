import type { HttpClient } from "./http";
import type { Convocatoria } from "./types";

export interface NuevaConvocatoria {
  jugadorId: string;
  equipoId: string;
}

export interface ResultadoLoteConvocatoria {
  creados: Convocatoria[];
  omitidos: string[];
}

export interface ConvocatoriasService {
  agregar: (partidoId: string, input: NuevaConvocatoria) => Promise<Convocatoria>;
  agregarLote: (partidoId: string, equipoId: string, jugadorIds: string[]) => Promise<ResultadoLoteConvocatoria>;
  marcar: (id: string, estado: Convocatoria["estado"]) => Promise<Convocatoria>;
  quitar: (id: string) => Promise<void>;
  /** Reemplaza todas las convocatorias del partido (HU-ALN-01). */
  reemplazar: (partidoId: string, lista: NuevaConvocatoria[]) => Promise<Convocatoria[]>;
}

export function createConvocatoriasService(http: HttpClient): ConvocatoriasService {
  return {
    agregar: (partidoId, input) => http.post<Convocatoria>(`/partidos/${partidoId}/convocatorias`, input),
    agregarLote: (partidoId, equipoId, jugadorIds) =>
      http.post<ResultadoLoteConvocatoria>(`/partidos/${partidoId}/convocatorias`, { equipoId, jugadorIds }),
    marcar: (id, estado) => http.patch<Convocatoria>(`/convocatorias/${id}`, { estado }),
    quitar: (id) => http.del(`/convocatorias/${id}`),
    reemplazar: (partidoId, lista) => http.put<Convocatoria[]>(`/partidos/${partidoId}/convocatorias`, { convocatorias: lista }),
  };
}
