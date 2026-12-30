import { useState, type JSX } from "react";
import { Collapsible, Content, Trigger } from "@radix-ui/react-collapsible";
import { ChevronDownIcon, ChevronUpIcon } from "@radix-ui/react-icons";
import type { EstadoPartido, Evento } from "../api/types";
import { formatoHora } from "../utils/fecha";
import { IconoEvento, etiquetaEvento } from "./EventoIcono";
import { Badge, Empty, SectionHeading } from "./ui";

interface Props {
  eventos: Evento[];
  nombreJugador: (id: string) => string;
  nombreEquipo: (id: string) => string;
  inicioEn: string | null;
  finEn: string | null;
  estadoPartido: EstadoPartido;
  minutoFin: number | null;
  colapsable?: boolean;
  abiertaInicial?: boolean;
}

/**
 * Cronologia unica de eventos de un partido: hitos de inicio/fin y
 * fila por evento (minuto, jugador/equipo, icono), orden inverso.
 * Continuidad: el minuto va siempre primero, en la misma columna
 * (w-10, alineado a la derecha), tanto en eventos con jugador como
 * en eventos de solo marcador, para que el ojo no salte de extremo
 * a extremo al revisar filas consecutivas.
 * En gestion se muestra colapsable con contador; en publico, expandida.
 */
export function Cronologia({ eventos, nombreJugador, nombreEquipo, inicioEn, finEn, estadoPartido, minutoFin, colapsable = false, abiertaInicial = true }: Props): JSX.Element {
  const [abierta, setAbierta] = useState(abiertaInicial);
  const muestraFin = finEn !== null || estadoPartido === "finalizado";
  const muestraInicio = inicioEn !== null || estadoPartido === "en_juego" || estadoPartido === "finalizado";

  const contenido = eventos.length === 0 && inicioEn === null && !muestraFin ? (
    <Empty texto="Sin goles." />
  ) : (
    <ul className="flex flex-col gap-1">
      {muestraFin ? (
        <li className="flex items-center bg-cancha-50 border border-cancha-600/20 rounded-lg px-3 min-h-11">
          <span className="text-sm font-medium text-cancha-800">
            {finEn ? `Fin ${formatoHora(finEn)}${minutoFin !== null ? ` · ${String(minutoFin)}'` : ""}` : "Fin"}
          </span>
        </li>
      ) : null}
      {[...eventos].reverse().map((e) => (
        e.jugadorId === null ? (
          // HU-SMR-01: evento de equipo sin jugador (solo marcador): "45' B — Gol".
          <li key={e.id} className="flex items-center justify-between gap-2 bg-white border border-stone-200 rounded-lg px-3 min-h-11" aria-label={`${etiquetaEvento(e.tipo)} de ${nombreEquipo(e.equipoId)}`}>
            <span className="text-sm font-medium flex items-center gap-2">
              <span className="w-10 shrink-0 text-right tabular-nums text-stone-600">{e.minuto !== null ? `${String(e.minuto)}'` : ""}</span>
              {nombreEquipo(e.equipoId)} — {etiquetaEvento(e.tipo)}
              <IconoEvento tipo={e.tipo} className="h-5 w-5" />
              {e.tipo === "autogol" ? <Badge tono="energia">Autogol</Badge> : null}
              {e.tipo === "penal" ? <Badge tono="peligro">Penal</Badge> : null}
            </span>
          </li>
        ) : (
          <li key={e.id} className="flex items-center justify-between gap-2 bg-white border border-stone-200 rounded-lg px-3 min-h-11" aria-label={`${etiquetaEvento(e.tipo)} de ${nombreJugador(e.jugadorId)}`}>
            <span className="text-sm font-medium flex items-center gap-2">
              <span className="w-10 shrink-0 text-right tabular-nums text-stone-600">{e.minuto !== null ? `${String(e.minuto)}'` : ""}</span>
              {nombreJugador(e.jugadorId)}
              <IconoEvento tipo={e.tipo} className="h-5 w-5" />
              {e.tipo === "autogol" ? <Badge tono="energia">Autogol</Badge> : null}
              {e.tipo === "penal" ? <Badge tono="peligro">Penal</Badge> : null}
            </span>
            <span className="text-sm text-stone-600">({nombreEquipo(e.equipoId)})</span>
          </li>
        )
      ))}
      {muestraInicio ? (
        <li className="flex items-center bg-cancha-50 border border-cancha-600/20 rounded-lg px-3 min-h-11">
          <span className="text-sm font-medium text-cancha-800">
            Inicio {inicioEn ? formatoHora(inicioEn) : null}
          </span>
        </li>
      ) : null}
    </ul>
  );

  if (!colapsable) {
    return (
      <>
        <SectionHeading>Cronología</SectionHeading>
        {contenido}
      </>
    );
  }
  return (
    <Collapsible open={abierta} onOpenChange={setAbierta}>
      <Trigger asChild>
        <button
          type="button"
          className="flex min-h-11 w-full items-center justify-between text-base font-semibold"
        >
          <span>{`Cronología (${String(eventos.length)})`}</span>
          {abierta ? <ChevronUpIcon className="w-5 h-5" /> : <ChevronDownIcon className="w-5 h-5" />}
        </button>
      </Trigger>
      <Content>{contenido}</Content>
    </Collapsible>
  );
}
