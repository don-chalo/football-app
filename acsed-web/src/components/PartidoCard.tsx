import { Badge, Card, IndicioEnlace, tonoPorEstado, etiquetaPorEstado } from "./ui";
import { formatoHora } from "../utils/fecha";

interface PartidoRowProps {
  id: string;
  localId: string;
  visitaId: string;
  fecha: string;
  estado: string;
  fase: string;
  penalesLocal: number | null;
  penalesVisita: number | null;
  clasificadoId: string | null;
  marcador: { local: number; visita: number };
  mapaEquipos: Map<string, string>;
  ligaNombre?: string;
  /** Cuando es true, la línea secundaria muestra solo la hora (la fecha la da el encabezado de grupo). */
  soloHora?: boolean;
}

export function PartidoCard(partido: PartidoRowProps) {
  const secundaria = [
    partido.ligaNombre || null,
    partido.fase || null,
    (partido.soloHora ? formatoHora(partido.fecha) : partido.fecha.slice(0, 10)) || null,
    partido.penalesLocal !== null && partido.penalesVisita !== null
      ? `Penales ${String(partido.penalesLocal)}-${String(partido.penalesVisita)}`
      : null,
  ].filter((x) => x !== null).join(" · ");
  return <Card className={partido.estado === "suspendido" ? "opacity-60" : ""}>
    <div className="flex items-center justify-between gap-2 min-h-11">
      <div className="min-w-0 flex-1">
        <div className="flex items-baseline justify-between gap-2">
          <span className="min-w-0 truncate font-bold">{partido.mapaEquipos.get(partido.localId) ?? "?"}</span>
          <span className="text-2xl font-black tabular-nums">{partido.marcador.local}</span>
        </div>
        <div className="flex items-baseline justify-between gap-2">
          <span className="min-w-0 truncate font-bold">{partido.mapaEquipos.get(partido.visitaId) ?? "?"}</span>
          <span className="text-2xl font-black tabular-nums">{partido.marcador.visita}</span>
        </div>
        <div className="flex items-baseline justify-start gap-2">
          {secundaria ? (
            <p className="text-xs text-neutral-600 mt-1">{secundaria}</p>
          ) : null}
          <Badge tono={tonoPorEstado(partido.estado)} pulso={partido.estado === "en_juego"}>{etiquetaPorEstado(partido.estado)}</Badge>
        </div>
      </div>
      <IndicioEnlace />
    </div>
  </Card>;
}
