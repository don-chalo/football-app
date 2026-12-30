import type { JSX } from "react";
import { useParams } from "react-router-dom";
import * as _ from "lodash";
import { services } from "../api/services";
import { Badge, Card, Empty, ErrorMsg, Loading, SectionHeading, SubHeading, Title, tonoPorEstado } from "../components/ui";
import { Cronologia } from "../components/Cronologia";
import { MVPIndicator } from "../components/MVPIndicator";
import { BotonCompartir } from "../components/BotonCompartir";
import { minutoDePartido } from "../hooks/useCronometro";
import { useNombresEquiposPartido, useNombresJugadoresPartido } from "../hooks/useNombres";
import { usePolling } from "../hooks/usePolling";
import { formatoFechaCorta } from "../utils/fecha";
import { esSoloMarcador } from "../utils/soloMarcador";
import { EQUIPO_SIN_NOMBRE, JUGADOR_SIN_NOMBRE } from "../utils/compartir";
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

  if (loading && !data) return <Loading texto="Cargando partido…" />;
  if (error && !data) return <ErrorMsg error={error} onRetry={refresh} />;
  if (!data) return <Empty texto="Partido no encontrado." />;
  const mapaJugadores = jugadores.mapa;
  const mapaEquipos = equipos.mapa;
  const errorNombres = jugadores.error ?? equipos.error;
  if (errorNombres) return <ErrorMsg error={errorNombres} onRetry={jugadores.error ? jugadores.refresh : equipos.refresh} />;
  if (!mapaJugadores || !mapaEquipos) return <Loading texto="Cargando nombres de equipos y jugadores…" />;
  const locales = data.convocatorias.filter((c) => c.equipoId === data.localId);
  const visitas = data.convocatorias.filter((c) => c.equipoId === data.visitaId);
  const minutoFin = data.finEn ? minutoDePartido(data, Date.now()) : null;
  const soloMarcador = (equipoId: string): boolean => esSoloMarcador(data.estado, data.convocatorias, equipoId);
  const hayEquipoSoloMarcador = soloMarcador(data.localId) || soloMarcador(data.visitaId);

  return (
    // Sistema de espaciado por proximidad: gap-1 dentro de un grupo
    // (marcador + penales), gap-4 entre grupos (marcador, fecha,
    // compartir, tarjetas). Sin márgenes sueltos (mb-*/mt-*) que
    // compitan con el gap del padre.
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        <Title>
          {/* Figura-Fondo (punto 5): el marcador es la figura (text-4xl
              font-bold); los nombres de los equipos son fondo (text-base
              font-medium), para que el resultado pese más que el resto. */}
          <h1 className="text-neutral-800">
            <span className="text-base font-medium">{mapaEquipos.get(data.localId) ?? EQUIPO_SIN_NOMBRE}</span>{" "}
            <span className="inline-block align-middle whitespace-nowrap text-4xl font-bold tabular-nums leading-none">{data.marcador.local} - {data.marcador.visita}</span>{" "}
            <span className="text-base font-medium">{mapaEquipos.get(data.visitaId) ?? EQUIPO_SIN_NOMBRE}</span>
          </h1>
          <Badge tono={tonoPorEstado(data.estado)} pulso={data.estado === "en_juego"}>{data.estado}</Badge>
        </Title>
        {data.penalesLocal !== null && data.penalesVisita !== null ? (
          // pl-12 = ancho del botón volver (w-10) + gap-x-2 de Title:
          // los penales quedan bajo el marcador, no bajo la flecha.
          <p className="pl-12 text-sm text-neutral-800">
            Penales: {data.penalesLocal}-{data.penalesVisita}
          </p>
        ) : null}
      </div>
      {/* Fecha + compartir en una sola fila secundaria alineada a la
          izquierda (flex-wrap: en pantallas angostas el botón baja
          alineado a la izquierda, no al extremo derecho). Sin wrapper
          justify-end de ancho completo: el vacío queda a la derecha
          (fin de línea), no a la izquierda del botón. La separación
          información/acción (Proximidad, punto 1) se mantiene por
          Similitud y Figura-Fondo (puntos 2 y 5): la fecha es texto
          neutro y el botón conserva su pill relleno, sin agrandarse.
          Si BotonCompartir devuelve null, la fila colapsa a solo la
          fecha. Cierre (punto 4): el botón conserva icono + texto. */}
      <div className="flex flex-wrap items-center justify-start gap-x-4 gap-y-2">
        <p className="text-sm text-neutral-800">
          <span>
            {(data.fase && " · ") || ""}
          </span>
          <span className="font-medium">Fecha de juego:&nbsp;</span>
          <span>
            {formatoFechaCorta(data.fecha)}
          </span>
        </p>
        <BotonCompartir detalle={data} mapaEquipos={mapaEquipos} mapaJugadores={mapaJugadores} />
      </div>
        {/* <ActorLine createdBy={data.createdBy} createdAt={data.createdAt} /> */}
      <Card className="text-neutral-800">
        <SectionHeading>Convocatoria</SectionHeading>
        {data.convocatorias.length === 0 && !hayEquipoSoloMarcador ? (
          <Empty texto="Sin convocatoria cargada." />
        ) : (
          <div className="grid grid-cols-2 gap-3">
            {[
              { equipoId: data.localId, jugadores: locales },
              { equipoId: data.visitaId, jugadores: visitas },
            ].map((columna) => (
              <div key={columna.equipoId} className="min-w-0">
                <SubHeading className="wrap-break-words">{mapaEquipos.get(columna.equipoId) ?? EQUIPO_SIN_NOMBRE}</SubHeading>
                {columna.jugadores.length === 0 ? (
                  <p className="text-sm text-stone-600">{soloMarcador(columna.equipoId) ? "Sin convocatoria — solo marcador." : "Sin jugadores."}</p>
                ) : (
                  <ul className="flex flex-col gap-1 text-sm">
                    {columna.jugadores.map((c) => (
                      <li key={c.id} className={c.estado === "ausente" ? "text-stone-600" : ""}>
                        <span className="wrap-break-words mr-1">{mapaJugadores.get(c.jugadorId) ?? JUGADOR_SIN_NOMBRE}</span>
                        {c.estado === "ausente" ? <Badge tono="neutro">Ausente</Badge> : null}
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
        <SectionHeading>Goleadores</SectionHeading>
        {goleadores.length === 0 && autogoles.length === 0 ? (
          <Empty texto="Sin goles." />
        ) : (
          <div className="flex flex-col gap-2">
            {goleadores.length > 0 ? (
              <ol className="flex flex-col gap-2 list-decimal list-inside">
                {goleadores.map((goleador) => (
                  <li key={goleador.nombre} className="flex justify-between gap-2">
                    {' '}
                    {mapaJugadores.get(goleador.nombre) ?? JUGADOR_SIN_NOMBRE}
                    <span className="font-medium">{goleador.goles} gol(es)</span>
                  </li>
                ))}
              </ol>
            ) : null}
            {autogoles.length > 0 ? (
              <div>
                <SubHeading className="mt-2">Autogoles</SubHeading>
                <ol className="flex flex-col gap-2 list-decimal list-inside">
                  {autogoles.map((goleador) => (
                    <li key={goleador.nombre} className="flex justify-between gap-2">
                      {' '}
                      {mapaJugadores.get(goleador.nombre) ?? JUGADOR_SIN_NOMBRE}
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
          nombreJugador={(id) => mapaJugadores.get(id) ?? JUGADOR_SIN_NOMBRE}
          nombreEquipo={(id) => mapaEquipos.get(id) ?? EQUIPO_SIN_NOMBRE}
          inicioEn={data.inicioEn}
          finEn={data.finEn}
          estadoPartido={data.estado}
          minutoFin={minutoFin}
        />
      </Card>
    </div>
  );
}
