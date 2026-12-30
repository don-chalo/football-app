import { useState, type FormEvent, type JSX } from "react";
import { Collapsible, Content, Trigger } from "@radix-ui/react-collapsible";
import { ChevronDownIcon, ChevronUpIcon } from "@radix-ui/react-icons";
import { useParams } from "react-router-dom";
import { mensajeError } from "../api/client";
import { services } from "../api/services";
import type { EstadoPartido } from "../api/types";
import { BotonCompartir } from "../components/BotonCompartir";
import { EditIcon } from "../components/icons/EditIcon";
import { CargaVivo } from "../components/CargaVivo";
import { Cronometro } from "../components/Cronometro";
import { Badge, Button, Card, Empty, ErrorMsg, Input, Loading, Title, tonoPorEstado } from "../components/ui";
import { minutoDePartido } from "../hooks/useCronometro";
import { useWakeLock } from "../hooks/useWakeLock";
import { useNombresEquiposPartido, useNombresJugadoresPartido } from "../hooks/useNombres";
import { usePolling } from "../hooks/usePolling";
import { formatoFechaCorta } from "../utils/fecha";
import { EQUIPO_SIN_NOMBRE } from "../utils/compartir";

export function PartidoManagePage(): JSX.Element {
  const { id = "" } = useParams();
  const [abiertaPenales, setAbiertaPenales] = useState(false);
  const detalle = usePolling(() => services.partidos.detalle(id), 15_000);
  const jugadores = useNombresJugadoresPartido(detalle.data);
  const equipos = useNombresEquiposPartido(detalle.data);

  // Mantener la pantalla activa mientras el partido esté en juego y no pausado.
  const pantallaActiva = detalle.data?.estado === "en_juego" && !detalle.data.pausaDesde;
  useWakeLock(pantallaActiva);

  if (detalle.loading && !detalle.data) return <Loading />;
  if (detalle.error && !detalle.data) return <ErrorMsg error={detalle.error} onRetry={detalle.refresh} />;
  if (!detalle.data) return <Empty texto="Partido no encontrado." />;
  const p = detalle.data;
  const mapaJugadores = jugadores.mapa;
  const mapaEquipos = equipos.mapa;
  const errorNombres = jugadores.error ?? equipos.error;
  if (errorNombres) return <ErrorMsg error={errorNombres} onRetry={jugadores.error ? jugadores.refresh : equipos.refresh} />;
  if (!mapaJugadores || !mapaEquipos) return <Loading />;

  return (
    <div className="flex flex-col gap-2">
      <Title>
        {/* Igual que en PartidoPage (Figura-Fondo, punto 5): el marcador
            es la figura (text-4xl font-bold); los nombres son fondo
            (text-base font-medium, sin mayúsculas). */}
        <h1 className="text-neutral-800">
          <span className="text-base font-medium">{mapaEquipos.get(p.localId) ?? EQUIPO_SIN_NOMBRE}</span>{" "}
          <span className="inline-block align-middle whitespace-nowrap text-4xl font-bold tabular-nums leading-none">{p.marcador.local} - {p.marcador.visita}</span>{" "}
          <span className="text-base font-medium">{mapaEquipos.get(p.visitaId) ?? EQUIPO_SIN_NOMBRE}</span>
        </h1>
        <Badge tono={tonoPorEstado(p.estado)} pulso={p.estado === "en_juego"}>{p.estado}</Badge>
      </Title>
      <div>
        {p.penalesLocal !== null && p.penalesVisita !== null ? (
          <p className="text-sm">
            Penales: {p.penalesLocal}-{p.penalesVisita}
          </p>
        ) : null}
      </div>
      {/* Igual que en PartidoPage: fecha + compartir en una sola fila
          secundaria alineada a la izquierda (flex-wrap: en pantallas
          angostas el botón baja alineado a la izquierda). Sin
          justify-between: el vacío ya no queda entre la fecha y el
          botón ni este se empuja al extremo derecho; queda a la
          derecha (fin de línea), con separación fija gap-x-4. Sin
          mb-2 suelto, que competía con el gap-2 del padre
          (Proximidad). Si BotonCompartir devuelve null, la fila
          colapsa a solo la fecha. */}
      <div className="flex flex-wrap items-center justify-start gap-x-4 gap-y-2">
        <p className="text-sm text-neutral-800">
          <span>
            {(p.fase && " · ") || ""}
          </span>
          <span className="font-bold">Fecha de juego:&nbsp;</span>
          <span>
            {formatoFechaCorta(p.fecha)}
          </span>
        </p>
        <BotonCompartir detalle={p} mapaEquipos={mapaEquipos} mapaJugadores={mapaJugadores} />
      </div>
        {/* <ActorLine createdBy={p.createdBy} createdAt={p.createdAt} /> */}
      <EstadoBotones id={p.id} estado={p.estado} fecha={p.fecha} onCambio={detalle.refresh} />

      {p.estado === "en_juego" ? <Cronometro partido={p} onCambio={detalle.refresh} /> : null}

      <Card>
        <h2 className="font-bold mb-2">Convocatoria y goles</h2>
        <CargaVivo
          partidoId={p.id}
          estadoPartido={p.estado}
          localId={p.localId}
          visitaId={p.visitaId}
          convocatorias={p.convocatorias}
          eventos={p.eventos}
          minutoAuto={p.estado === "en_juego" && !p.pausaDesde ? minutoDePartido(p, Date.now()) : null}
          inicioEn={p.inicioEn}
          finEn={p.finEn}
          minutoFin={p.finEn ? minutoDePartido(p, Date.now()) : null}
          mvpJugadorId={p.mvpJugadorId}
          nombreJugador={(jid) => mapaJugadores.get(jid) ?? jid}
          nombreEquipo={(eid) => mapaEquipos.get(eid) ?? eid}
          onCambio={detalle.refresh}
        />
      </Card>

      <Card>
        <Collapsible open={abiertaPenales} onOpenChange={setAbiertaPenales}>
          <Trigger asChild>
            <button
              type="button"
              className="flex min-h-11 w-full items-center justify-between font-bold"
            >
              <span>Penales (definición)</span>
              {abiertaPenales ? <ChevronUpIcon className="w-5 h-5" /> : <ChevronDownIcon className="w-5 h-5" />}
            </button>
          </Trigger>
          <Content>
            <PenalesForm
              partidoId={p.id}
              localId={p.localId}
              visitaId={p.visitaId}
              nombreEquipo={(eid) => mapaEquipos.get(eid) ?? eid}
              onCambio={detalle.refresh}
            />
          </Content>
        </Collapsible>
      </Card>
    </div>
  );
}

/** ISO -> valor local "YYYY-MM-DDTHH:mm" para <input type="datetime-local">. */
function aValorLocal(iso: string): string {
  const f = new Date(iso);
  const dos = (n: number): string => String(n).padStart(2, "0");
  return `${String(f.getFullYear())}-${dos(f.getMonth() + 1)}-${dos(f.getDate())}T${dos(f.getHours())}:${dos(f.getMinutes())}`;
}

function EstadoBotones({ id, estado, fecha, onCambio }: { id: string; estado: string; fecha: string; onCambio: () => void }): JSX.Element {
  const [error, setError] = useState<unknown>(null);
  const [confirmaSusp, setConfirmaSusp] = useState(false);
  const [confirmaFin, setConfirmaFin] = useState(false);
  const [editandoFecha, setEditandoFecha] = useState(false);
  const [fechaNueva, setFechaNueva] = useState("");
  const [errorFecha, setErrorFecha] = useState<unknown>(null);
  const [guardandoFecha, setGuardandoFecha] = useState(false);
  const puedeIniciar = Date.now() >= new Date(fecha).getTime();

  function abrirEdicionFecha(): void {
    setErrorFecha(null);
    setFechaNueva(aValorLocal(fecha));
    setEditandoFecha(true);
  }

  async function guardarFecha(e: FormEvent): Promise<void> {
    e.preventDefault();
    if (!fechaNueva) return;
    const iso = new Date(fechaNueva).toISOString();
    setErrorFecha(null);
    setGuardandoFecha(true);
    try {
      await services.partidos.actualizarFecha(id, iso);
      setEditandoFecha(false);
      onCambio();
    } catch (err) {
      setErrorFecha(err);
    } finally {
      setGuardandoFecha(false);
    }
  }
  async function cambiar(nuevo: EstadoPartido): Promise<void> {
    setError(null);
    try {
      await services.partidos.cambiarEstado(id, nuevo);
      setConfirmaSusp(false);
      setConfirmaFin(false);
      onCambio();
    } catch (err) {
      setError(err);
    }
  }
  return (
    <>
      {
        (estado === "programado" || estado === "en_juego") && <Card>
          <div className="flex flex-col gap-2">
            {estado === "programado" ? (
              <>
                <Button className="w-full" disabled={!puedeIniciar} onClick={() => void cambiar("en_juego")}>Poner en juego</Button>
                {!puedeIniciar && !editandoFecha ? (
                  <div className="flex items-center gap-1">
                    <p className="text-sm text-stone-500">Disponible desde {formatoFechaCorta(fecha)}</p>
                    <button type="button" onClick={abrirEdicionFecha} className="min-h-11 min-w-11 inline-flex items-center justify-center text-cancha-800" aria-label="Editar fecha de programación">
                      <EditIcon />
                    </button>
                  </div>
                ) : null}
                {!puedeIniciar && editandoFecha ? (
                  <form onSubmit={(e) => { void guardarFecha(e); }} className="flex flex-col gap-2">
                    <Input aria-label="Fecha y hora" type="datetime-local" value={fechaNueva} onChange={(e) => { setFechaNueva(e.target.value); }} />
                    {errorFecha ? <p className="text-red-700">{mensajeError(errorFecha)}</p> : null}
                    <div className="flex gap-2">
                      <Button className="flex-1" disabled={guardandoFecha || !fechaNueva}>{guardandoFecha ? "Guardando..." : "Guardar fecha"}</Button>
                      <button type="button" onClick={() => { setEditandoFecha(false); }} className="min-h-11 flex-1 rounded-lg border border-neutral-300 px-2 text-sm">Cancelar</button>
                    </div>
                  </form>
                ) : null}
                {confirmaSusp ? (
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => void cambiar("suspendido")}
                      className="min-h-11 flex-1 rounded-lg bg-red-700 px-2 font-bold text-white text-sm"
                    >
                      Confirmar
                    </button>
                    <button
                      type="button"
                      onClick={() => { setConfirmaSusp(false); }}
                      className="min-h-11 flex-1 rounded-lg border border-neutral-300 px-2 text-sm"
                    >
                      No
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => { setConfirmaSusp(true); }}
                    className="min-h-11 w-full rounded-lg border border-neutral-300 px-2 text-red-700 text-sm"
                  >
                    Suspender
                  </button>
                )}
              </>
            ) : null}
            {estado === "en_juego" ? (
              confirmaFin ? (
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => void cambiar("finalizado")}
                    className="min-h-11 flex-1 rounded-lg bg-red-700 px-2 font-bold text-white text-sm"
                  >
                    Confirmar
                  </button>
                  <button
                    type="button"
                    onClick={() => { setConfirmaFin(false); }}
                    className="min-h-11 flex-1 rounded-lg border border-neutral-300 px-2 text-sm"
                  >
                    No
                  </button>
                </div>
              ) : (
                <Button className="w-full" onClick={() => { setConfirmaFin(true); }}>Finalizar</Button>
              )
            ) : null}
            {error ? <p className="text-red-700">{mensajeError(error)}</p> : null}
          </div>
        </Card>
      }
    </>
  );
}

function PenalesForm({ partidoId, localId, visitaId, nombreEquipo, onCambio }: {
  partidoId: string;
  localId: string;
  visitaId: string;
  nombreEquipo: (id: string) => string;
  onCambio: () => void;
}): JSX.Element {
  const [gl, setGl] = useState("");
  const [gv, setGv] = useState("");
  const [clas, setClas] = useState("");
  const [error, setError] = useState<unknown>(null);
  const [ok, setOk] = useState(false);

  async function guardar(e: FormEvent): Promise<void> {
    e.preventDefault();
    setError(null);
    setOk(false);
    try {
      await services.partidos.actualizarPenales(partidoId, {
        penalesLocal: gl === "" ? null : Number(gl),
        penalesVisita: gv === "" ? null : Number(gv),
        clasificadoId: clas === "" ? null : clas,
      });
      setOk(true);
      onCambio();
    } catch (err) {
      setError(err);
    }
  }

  return (
    <form onSubmit={(e) => { void guardar(e); }} className="flex flex-col gap-2">
      <div className="flex gap-2">
        <Input aria-label="Penales local" placeholder="Pen. local" inputMode="numeric" value={gl} onChange={(e) => { setGl(e.target.value); }} />
        <Input aria-label="Penales visita" placeholder="Pen. visita" inputMode="numeric" value={gv} onChange={(e) => { setGv(e.target.value); }} />
      </div>
      <select aria-label="Clasificado" className="min-h-11 rounded-lg border px-3 bg-nutral-100" value={clas} onChange={(e) => { setClas(e.target.value); }}>
        <option value="">Clasificado...</option>
        <option value={localId}>{nombreEquipo(localId)}</option>
        <option value={visitaId}>{nombreEquipo(visitaId)}</option>
      </select>
      {error ? <p className="text-red-700">{mensajeError(error)}</p> : null}
      {ok ? <p className="text-cancha-700">Guardado (no suma a goleadores).</p> : null}
      <Button>Guardar penales</Button>
    </form>
  );
}
