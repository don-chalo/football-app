import type { JSX } from "react";
import { useParams } from "react-router-dom";
import * as _ from "lodash";
import { services } from "../api/services";
import { Badge, Card, Empty, ErrorMsg, Loading, Title, tonoPorEstado } from "../components/ui";
import { Cronologia } from "../components/Cronologia";
import { MVPIndicator } from "../components/MVPIndicator";
import { BotonCompartir } from "../components/BotonCompartir";
import { minutoDePartido } from "../hooks/useCronometro";
import { useNombresEquiposPartido, useNombresJugadoresPartido } from "../hooks/useNombres";
import { usePolling } from "../hooks/usePolling";
import { formatoFechaCorta } from "../utils/fecha";
import { esSoloMarcador } from "../utils/soloMarcador";
import type { Evento } from "../api/types";

/** Evento con autor (jugador). Los eventos de solo marcador no generan filas de goleadores. */
function conJugador(e: Evento): e is Evento & { jugadorId: string } {
  return e.jugadorId !== null;
}

export function PartidoPage(): JSX.Element {
  const { id = "" } = useParams();
  const { data, error, loading, refresh } = usePolling(() => services.partidos.detalle(id), 12_000);
  const jugadores = useNombresJugadoresPartido(data);
  const equipos = useNombresEquiposPartido(data);
  const goleadores = _.orderBy(
    _.map(
      _.reduce(
        data?.eventos.filter(conJugador).filter((e) => e.tipo === "gol" || e.tipo === "penal") || [],
        (result: Record<string, number>, value: { jugadorId: string }) => {
          result[value.jugadorId] = (result[value.jugadorId] || 0) + 1;
          return result;
        },
        {}
      ),
      (value, key) => ({ nombre: key, goles: value })
    ),
    ["goles", "nombre"],
    ["desc", "asc"]
  );

  const autogoles = _.orderBy(
    _.map(
      _.reduce(
        data?.eventos.filter(conJugador).filter((e) => e.tipo === "autogol") || [],
        (result: Record<string, number>, value: { jugadorId: string }) => {
          result[value.jugadorId] = (result[value.jugadorId] || 0) + 1;
          return result;
        },
        {}
      ),
      (value, key) => ({ nombre: key, goles: value })
    ),
    ["goles", "nombre"],
    ["desc", "asc"]
  );

  if (loading && !data) return <Loading />;
  if (error && !data) return <ErrorMsg error={error} onRetry={refresh} />;
  if (!data) return <Empty texto="Partido no encontrado." />;
  const mapaJugadores = jugadores.mapa;
  const mapaEquipos = equipos.mapa;
  const errorNombres = jugadores.error ?? equipos.error;
  if (errorNombres) return <ErrorMsg error={errorNombres} onRetry={jugadores.error ? jugadores.refresh : equipos.refresh} />;
  if (!mapaJugadores || !mapaEquipos) return <Loading />;
  const locales = data.convocatorias.filter((c) => c.equipoId === data.localId);
  const visitas = data.convocatorias.filter((c) => c.equipoId === data.visitaId);
  const minutoFin = data.finEn ? minutoDePartido(data, Date.now()) : null;
  const soloMarcador = (equipoId: string): boolean => esSoloMarcador(data.estado, data.convocatorias, equipoId);
  const hayEquipoSoloMarcador = soloMarcador(data.localId) || soloMarcador(data.visitaId);

  return (
    <div className="flex flex-col gap-2">
      <Title>
        <h1 className="text-lg font-bold text-neutral-800">
          {(mapaEquipos.get(data.localId) ?? "?").toUpperCase()} {data.marcador.local} - {data.marcador.visita}{" "} {(mapaEquipos.get(data.visitaId) ?? "?").toUpperCase()}
        </h1>
        <Badge tono={tonoPorEstado(data.estado)} pulso={data.estado === "en_juego"}>{data.estado}</Badge>
      </Title>
      <div>
        {data.penalesLocal !== null && data.penalesVisita !== null ? (
          <p className="text-sm text-neutral-800">
            Penales: {data.penalesLocal}-{data.penalesVisita}
          </p>
        ) : null}
      </div>
      <div className="flex items-center justify-between gap-2 mb-2">
        <p className="text-sm text-neutral-800">
          <span>
            {(data.fase && " · ") || ""}
          </span>
          <span className="font-bold">Fecha de juego:&nbsp;</span>
          <span>
            {formatoFechaCorta(data.fecha)}
          </span>
        </p>
        <BotonCompartir detalle={data} mapaEquipos={mapaEquipos} mapaJugadores={mapaJugadores} />
      </div>
        {/* <ActorLine createdBy={data.createdBy} createdAt={data.createdAt} /> */}
      <Card className="text-neutral-800">
        <h2 className="font-bold mb-2">Convocatoria</h2>
        {data.convocatorias.length === 0 && !hayEquipoSoloMarcador ? (
          <Empty texto="Sin convocatoria cargada." />
        ) : (
          <div className="grid grid-cols-2 gap-3">
            {[
              { equipoId: data.localId, jugadores: locales },
              { equipoId: data.visitaId, jugadores: visitas },
            ].map((columna) => (
              <div key={columna.equipoId} className="min-w-0">
                <h3 className="font-bold mb-1 wrap-break-words">{mapaEquipos.get(columna.equipoId) ?? "?"}</h3>
                {columna.jugadores.length === 0 ? (
                  <p className="text-sm text-stone-500">{soloMarcador(columna.equipoId) ? "Sin convocatoria — solo marcador." : "Sin jugadores."}</p>
                ) : (
                  <ul className="flex flex-col gap-1 text-sm">
                    {columna.jugadores.map((c) => (
                      <li key={c.id} className={c.estado === "ausente" ? "text-stone-400" : ""}>
                        <span className="wrap-break-words">{mapaJugadores.get(c.jugadorId) ?? "?"}</span>
                        {c.estado === "ausente" ? <span> (ausente)</span> : null}
                        { data.estado === "finalizado" && c.jugadorId === data.mvpJugadorId && <MVPIndicator /> }
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            ))}
          </div>
        )}
      </Card>
      <Card className="text-neutral-800">
        <h2 className="font-bold mb-2">Goleadores</h2>
        {goleadores.length === 0 && autogoles.length === 0 ? (
          <Empty texto="Sin goles." />
        ) : (
          <div className="flex flex-col gap-2">
            {goleadores.length > 0 ? (
              <ol className="flex flex-col gap-2 list-decimal">
                {goleadores.map((goleador) => (
                  <li key={goleador.nombre} className="flex justify-between gap-2">
                    {' '}
                    {mapaJugadores.get(goleador.nombre)}
                    <span className="font-medium">{goleador.goles} gol(es)</span>
                  </li>
                ))}
              </ol>
            ) : null}
            {autogoles.length > 0 ? (
              <div>
                <h3 className="font-bold mb-1 mt-2">Autogoles</h3>
                <ol className="flex flex-col gap-2 list-decimal list-inside">
                  {autogoles.map((goleador) => (
                    <li key={goleador.nombre} className="flex justify-between gap-2">
                      {' '}
                      {mapaJugadores.get(goleador.nombre)}
                      <span className="font-medium">{goleador.goles} autogol(es)</span>
                    </li>
                  ))}
                </ol>
              </div>
            ) : null}
          </div>
        )}
      </Card>
      <Card className="text-neutral-800">
        <Cronologia
          eventos={data.eventos}
          nombreJugador={(id) => mapaJugadores.get(id) ?? "?"}
          nombreEquipo={(id) => mapaEquipos.get(id) ?? "?"}
          inicioEn={data.inicioEn}
          finEn={data.finEn}
          estadoPartido={data.estado}
          minutoFin={minutoFin}
        />
      </Card>
    </div>
  );
}
