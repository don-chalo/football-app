import { useMemo, useState, type JSX } from "react";
import { ApiError, mensajeError } from "../api/client";
import { services } from "../api/services";
import type { Convocatoria, EstadoPartido, Evento, TipoEvento } from "../api/types";
import { Button, Input, Sheet, Toast } from "./ui";
import { Cronologia } from "./Cronologia";
import { AlineacionAutomatica } from "./AlineacionAutomatica";
import { MVPIndicator } from "./MVPIndicator";
import { usePolling } from "../hooks/usePolling";
import { esSoloMarcador, golesDeEquipo } from "../utils/soloMarcador";

const TIPOS_GOL: Array<{ tipo: TipoEvento; txt: string }> = [
  { tipo: "gol", txt: "GOL" },
  { tipo: "autogol", txt: "AUTOGOL" },
  { tipo: "penal", txt: "PENAL" },
];

const TIPOS_TARJETA: Array<{ tipo: TipoEvento; txt: string; chip: string }> = [
  { tipo: "amarilla", txt: "T. AMARILLA", chip: "bg-energia-400" },
  { tipo: "roja", txt: "T. ROJA", chip: "bg-red-600" },
];

function esTarjeta(tipo: TipoEvento): boolean {
  return tipo === "amarilla" || tipo === "roja";
}

const TIPO_TXT: Record<TipoEvento, string> = {
  gol: "Gol",
  autogol: "Autogol",
  penal: "Penal",
  amarilla: "T. amarilla",
  roja: "T. roja",
};

interface Props {
  partidoId: string;
  estadoPartido: EstadoPartido;
  localId: string;
  visitaId: string;
  convocatorias: Convocatoria[];
  eventos: Evento[];
  minutoAuto: number | null;
  inicioEn: string | null;
  finEn: string | null;
  minutoFin: number | null;
  mvpJugadorId: string | null;
  nombreJugador: (id: string) => string;
  nombreEquipo: (id: string) => string;
  onCambio: () => void;
}

/**
 * Lista unica de convocatoria y carga de goles: todos los convocados
 * (presentes y ausentes) por equipo, tap en jugador -> sheet con
 * goles (segun estado), Ausente/Quitar, y alta por equipo.
 * HU-SMR-01: un equipo sin convocatoria en partido iniciado es "solo marcador":
 * carga eventos sin jugador desde una sheet propia.
 */
export function CargaVivo({ partidoId, estadoPartido, localId, visitaId, convocatorias, eventos, minutoAuto, inicioEn, finEn, minutoFin, mvpJugadorId, nombreJugador, nombreEquipo, onCambio }: Props): JSX.Element {
  type Hoja =
    | { modo: "agregar"; convocatoriaId: string; jugadorId: string; equipoId: string; convocado: boolean }
    | { modo: "quitar"; jugadorId: string }
    | { modo: "agregar-jugador"; equipoId: string }
    | { modo: "marcador"; equipoId: string };
  const [hoja, setHoja] = useState<Hoja | null>(null);
  const [minuto, setMinuto] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [tipoGol, setTipoGol] = useState<TipoEvento | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [deshacerId, setDeshacerId] = useState<string | null>(null);
  const [deshacerTipo, setDeshacerTipo] = useState<TipoEvento | null>(null);
  const [confirmarQuitar, setConfirmarQuitar] = useState<string | null>(null);
  const [avisoQuitar, setAvisoQuitar] = useState<string | null>(null);
  const [seleccion, setSeleccion] = useState<string[]>([]);
  const [filtro, setFiltro] = useState("");
  const [avisoAgregados, setAvisoAgregados] = useState<string | null>(null);
  const [errorMvp, setErrorMvp] = useState<string | null>(null);
  const [enviandoMvp, setEnviandoMvp] = useState(false);

  const catalogo = usePolling(() => services.jugadores.listar(), 60_000);

  const equipos = [localId, visitaId];
  const ofreceGoles = estadoPartido === "en_juego" || estadoPartido === "finalizado";
  const sinAcciones = estadoPartido === "suspendido";

  const conteos = useMemo(() => {
    const mapa = new Map<string, { goles: number; autogoles: number; penales: number; amarillas: number; rojas: number }>();
    for (const e of eventos) {
      // Eventos de solo marcador (sin jugador) no se atribuyen a ningun jugador.
      if (e.jugadorId === null) continue;
      const actual = mapa.get(e.jugadorId) ?? { goles: 0, autogoles: 0, penales: 0, amarillas: 0, rojas: 0 };
      if (e.tipo === "gol") actual.goles += 1;
      else if (e.tipo === "autogol") actual.autogoles += 1;
      else if (e.tipo === "amarilla") actual.amarillas += 1;
      else if (e.tipo === "roja") actual.rojas += 1;
      else actual.penales += 1;
      mapa.set(e.jugadorId, actual);
    }
    return mapa;
  }, [eventos]);

  function textoConteos(jugadorId: string): string | null {
    const c = conteos.get(jugadorId);
    if (!c) return null;
    const partes: string[] = [];
    if (c.goles > 0) partes.push(`G ${String(c.goles)}`);
    if (c.autogoles > 0) partes.push(`AG ${String(c.autogoles)}`);
    if (c.penales > 0) partes.push(`P ${String(c.penales)}`);
    if (c.amarillas > 0) partes.push(`TA ${String(c.amarillas)}`);
    if (c.rojas > 0) partes.push(`TR ${String(c.rojas)}`);
    return partes.length > 0 ? partes.join(" · ") : null;
  }

  function tieneEventos(jugadorId: string): boolean {
    return textoConteos(jugadorId) !== null;
  }

  function cerrarHoja(): void {
    setHoja(null);
    setConfirmarQuitar(null);
    setAvisoQuitar(null);
    setSeleccion([]);
    setFiltro("");
  }

  async function registrar(tipo: TipoEvento): Promise<void> {
    if (!hoja || (hoja.modo !== "agregar" && hoja.modo !== "marcador") || enviando) return;
    setTipoGol(tipo);
    setEnviando(true);
    setError(null);
    try {
      const min = minutoAuto ?? (minuto.trim() === "" ? null : Number(minuto));
      // Solo marcador: el evento se envía sin jugadorId (el backend lo acepta si el equipo no tiene convocatorias).
      const ev = await services.eventos.registrar(partidoId, {
        ...(hoja.modo === "agregar" ? { jugadorId: hoja.jugadorId } : {}),
        equipoId: hoja.equipoId,
        tipo,
        minuto: min,
      });
      cerrarHoja();
      setMinuto("");
      setDeshacerId(ev.id);
      setDeshacerTipo(tipo);
      onCambio();
    } catch (err) {
      setError(err);
    } finally {
      setEnviando(false);
    }
  }

  async function registrarMvp(jugadorId: string | null): Promise<void> {
    if (enviandoMvp) return;
    setEnviandoMvp(true);
    setErrorMvp(null);
    try {
      await services.partidos.registrarMvp(partidoId, jugadorId);
      cerrarHoja();
      onCambio();
    } catch (err) {
      // Errores de regla de negocio (422) muestran su mensaje; otros, un texto genérico.
      setErrorMvp(err instanceof ApiError && err.status === 422 ? err.message : "No se pudo guardar el MVP.");
    } finally {
      setEnviandoMvp(false);
    }
  }

  async function marcarAusente(): Promise<void> {
    if (!hoja || hoja.modo !== "agregar" || enviando) return;
    setEnviando(true);
    setError(null);
    try {
      await services.convocatorias.marcar(hoja.convocatoriaId, hoja.convocado ? "ausente" : "convocado");
      cerrarHoja();
      onCambio();
    } catch (err) {
      setError(err);
    } finally {
      setEnviando(false);
    }
  }

  async function quitar(): Promise<void> {
    if (!hoja || hoja.modo !== "agregar") return;
    const convocatoriaId = hoja.convocatoriaId;
    if (confirmarQuitar !== convocatoriaId) {
      setConfirmarQuitar(convocatoriaId);
      setAvisoQuitar(null);
      return;
    }
    if (eventos.some((e) => e.jugadorId === hoja.jugadorId)) {
      setAvisoQuitar(`No se puede quitar a ${nombreJugador(hoja.jugadorId)}: tiene goles registrados, bórralos primero.`);
      setConfirmarQuitar(null);
      return;
    }
    setError(null);
    try {
      await services.convocatorias.quitar(convocatoriaId);
      cerrarHoja();
      onCambio();
    } catch (err) {
      setError(err);
    }
  }

  async function agregarLoteJugadores(equipoId: string): Promise<void> {
    if (seleccion.length === 0 || enviando) return;
    setEnviando(true);
    setError(null);
    try {
      const r = await services.convocatorias.agregarLote(partidoId, equipoId, seleccion);
      const n = r.creados.length;
      setAvisoAgregados(`${String(n)} jugador${n === 1 ? "" : "es"} agregado${n === 1 ? "" : "s"}`);
      cerrarHoja();
      onCambio();
    } catch (err) {
      setError(err);
    } finally {
      setEnviando(false);
    }
  }

  function alternarSeleccion(jugadorId: string): void {
    setSeleccion((prev) => (prev.includes(jugadorId) ? prev.filter((id) => id !== jugadorId) : [...prev, jugadorId]));
  }

  async function borrar(id: string): Promise<void> {
    await services.eventos.eliminar(id);
    if (deshacerId === id) {
      setDeshacerId(null);
      setDeshacerTipo(null);
    }
    onCambio();
  }

  async function deshacer(): Promise<void> {
    if (!deshacerId) return;
    const id = deshacerId;
    setDeshacerId(null);
    setDeshacerTipo(null);
    await borrar(id);
  }

  const eventosJugador = hoja?.modo === "quitar" ? eventos.filter((e) => e.jugadorId === hoja.jugadorId) : [];
  const eventosSoloMarcador = hoja?.modo === "marcador"
    ? eventos.filter((e) => e.jugadorId === null && e.equipoId === hoja.equipoId)
    : [];
  const disponibles = (catalogo.data ?? []).filter((j) => !convocatorias.some((c) => c.jugadorId === j.id));
  const filtroNorm = filtro.trim().toLowerCase();
  const filtrados = filtroNorm === "" ? disponibles : disponibles.filter((j) => j.nombre.toLowerCase().includes(filtroNorm));
  const tituloHoja = !hoja
    ? ""
    : hoja.modo === "quitar"
      ? `Quitar gol de ${nombreJugador(hoja.jugadorId)}`
      : hoja.modo === "agregar-jugador"
        ? `${nombreEquipo(hoja.equipoId)} · Agregar`
        : hoja.modo === "marcador"
          ? `${nombreEquipo(hoja.equipoId)} · Solo marcador`
          : nombreJugador(hoja.jugadorId);

  // Botones de tipo de evento + minuto: los usan la sheet de jugador y la de solo marcador.
  function botonesEvento(): JSX.Element {
    return (
      <>
        <div className="flex gap-2">
          {TIPOS_GOL.map((t) => (
            <Button key={t.tipo} disabled={enviando} onClick={() => void registrar(t.tipo)} className="min-h-14 flex-1 text-lg">
              {enviando && t.tipo === tipoGol ? "Enviando..." : t.txt}
            </Button>
          ))}
        </div>
        <div className="flex gap-2">
          {TIPOS_TARJETA.map((t) => (
            <Button key={t.tipo} disabled={enviando} onClick={() => void registrar(t.tipo)} className="min-h-14 flex-1 text-md">
              {enviando && t.tipo === tipoGol ? "Enviando..." : (
                <span className="flex items-center gap-2">
                  <span aria-hidden="true" className={`inline-block h-5 w-4 rounded-sm ${t.chip}`} />
                  {t.txt}
                </span>
              )}
            </Button>
          ))}
        </div>
        {minutoAuto !== null ? (
          <p className="text-sm text-cancha-700 font-medium">Minuto: {minutoAuto}&apos; (auto)</p>
        ) : (
          <Input
            aria-label="Minuto (opcional)"
            placeholder="Minuto (opcional)"
            inputMode="numeric"
            value={minuto}
            onChange={(e) => { setMinuto(e.target.value); }}
          />
        )}
      </>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      {equipos.map((equipoId) => {
        const lista = convocatorias.filter((c) => c.equipoId === equipoId);
        const soloMarcador = esSoloMarcador(estadoPartido, convocatorias, equipoId);
        return (
          <div key={equipoId}>
            <h3 className="font-bold mb-1">
              {nombreEquipo(equipoId)}
              {soloMarcador ? (
                <span className="font-normal text-stone-500"> · {String(golesDeEquipo(eventos, equipoId, localId, visitaId))} gol(es)</span>
              ) : null}
            </h3>
            <div className="flex flex-col gap-1">
              {lista.map((c) => {
                const ausente = c.estado === "ausente";
                return (
                  <div key={c.id} className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={sinAcciones}
                      onClick={() => {
                        setError(null);
                        setHoja({ modo: "agregar", convocatoriaId: c.id, jugadorId: c.jugadorId, equipoId: c.equipoId, convocado: !ausente });
                      }}
                      className={`min-h-13 flex flex-1 items-center justify-between gap-2 rounded-lg bg-neutral-50 border border-neutral-200 px-3 text-left font-medium active:bg-cancha-100${ausente ? " opacity-60" : ""} disabled:opacity-60`}
                    >
                      <span className="min-w-0 wrap-break-words">
                        <span className="mr-1">{nombreJugador(c.jugadorId)}</span>
                        {ausente ? <span> (ausente)</span> : null}
                        { c.jugadorId === mvpJugadorId && <MVPIndicator /> }
                      </span>
                      {textoConteos(c.jugadorId) ? (
                        <span className="shrink-0 text-sm font-normal text-stone-500">{textoConteos(c.jugadorId)}</span>
                      ) : null}
                    </button>
                    {tieneEventos(c.jugadorId) && !sinAcciones ? (
                      <button
                        type="button"
                        aria-label={`Quitar gol de ${nombreJugador(c.jugadorId)}`}
                        onClick={() => {
                          setError(null);
                          setHoja({ modo: "quitar", jugadorId: c.jugadorId });
                        }}
                        className="min-h-11 min-w-11 shrink-0 rounded-lg bg-neutral-50 border border-neutral-200 px-2 text-red-700 font-bold"
                      >
                        -
                      </button>
                    ) : null}
                  </div>
                );
              })}
              {soloMarcador ? (
                <>
                  <p className="text-sm text-stone-500">Sin convocatoria — solo marcador</p>
                  <button
                    type="button"
                    disabled={sinAcciones}
                    onClick={() => {
                      setError(null);
                      setHoja({ modo: "marcador", equipoId });
                    }}
                    className="min-h-13 flex items-center justify-center gap-2 rounded-lg bg-neutral-50 border border-neutral-200 px-3 font-medium active:bg-cancha-100 disabled:opacity-60"
                  >
                    Cargar goles y tarjetas
                  </button>
                </>
              ) : null}
              {!sinAcciones && !soloMarcador ? (
                <button
                  type="button"
                  onClick={() => {
                    setError(null);
                    setSeleccion([]);
                    setFiltro("");
                    setHoja({ modo: "agregar-jugador", equipoId });
                  }}
                  className="min-h-11 flex items-center justify-center gap-2 rounded-lg border border-dashed border-cancha-600/40 px-3 text-cancha-700 font-medium"
                >
                  + Agregar jugador
                </button>
              ) : null}
            </div>
          </div>
        );
      })}
      {error ? <p className="text-red-700">{mensajeError(error)} (no se registró, reintenta)</p> : null}

      {estadoPartido === "programado" ? (
        <AlineacionAutomatica
          partidoId={partidoId}
          localId={localId}
          visitaId={visitaId}
          convocatorias={convocatorias}
          jugadores={catalogo.data ?? []}
          nombreEquipo={nombreEquipo}
          onCambio={onCambio}
        />
      ) : null}

      <Cronologia
        colapsable
        abiertaInicial={estadoPartido === "finalizado"}
        eventos={eventos}
        nombreJugador={nombreJugador}
        nombreEquipo={nombreEquipo}
        inicioEn={inicioEn}
        finEn={finEn}
        estadoPartido={estadoPartido}
        minutoFin={minutoFin}
      />

      <Sheet
        open={hoja !== null}
        onOpenChange={(v) => { if (!v) cerrarHoja(); }}
        title={tituloHoja}
      >
        {hoja?.modo === "quitar" ? (
          <div className="flex flex-col gap-2">
            {eventosJugador.length === 0 ? (
              <p className="text-sm text-stone-500">Sin goles de este jugador.</p>
            ) : (
              <ul className="flex flex-col gap-1">
                {[...eventosJugador].reverse().map((e) => (
                  <li key={e.id} className="flex items-center justify-between bg-white border border-stone-200 rounded-lg px-3 min-h-11">
                    <span className="text-sm">
                      {nombreJugador(e.jugadorId ?? "")} · {TIPO_TXT[e.tipo]}
                      {e.minuto !== null ? ` ${e.minuto.toString()}'` : ""}
                    </span>
                    <button
                      type="button"
                      aria-label={`Borrar gol de ${nombreJugador(e.jugadorId ?? "")}`}
                      onClick={() => void borrar(e.id)}
                      className="min-h-11 px-2 text-red-700 font-bold"
                    >
                      ×
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        ) : hoja?.modo === "agregar-jugador" ? (
          <div className="flex flex-col gap-2">
            <Input
              aria-label="Filtrar jugadores por nombre"
              placeholder="Filtrar por nombre"
              value={filtro}
              onChange={(e) => { setFiltro(e.target.value); }}
            />
            {filtrados.length === 0 ? (
              <p className="text-sm text-stone-500">
                {disponibles.length === 0 ? "Sin jugadores disponibles." : "Sin coincidencias."}
              </p>
            ) : (
              <div className="flex flex-col gap-1 max-h-72 overflow-y-auto">
                {filtrados.map((j) => {
                  const elegido = seleccion.includes(j.id);
                  return (
                    <button
                      key={j.id}
                      type="button"
                      aria-pressed={elegido}
                      onClick={() => { alternarSeleccion(j.id); }}
                      className={`min-h-13 flex items-center justify-between gap-2 rounded-lg border px-3 text-left font-medium ${
                        elegido
                          ? "bg-cancha-100 border-cancha-600 text-cancha-950"
                          : "bg-neutral-50 border-neutral-200 active:bg-cancha-100"
                      }`}
                    >
                      <span>{j.nombre}</span>
                      {elegido ? <span aria-hidden="true" className="font-bold text-cancha-700">✓</span> : null}
                    </button>
                  );
                })}
              </div>
            )}
            <Button
              disabled={seleccion.length === 0 || enviando}
              onClick={() => void agregarLoteJugadores(hoja.equipoId)}
              className="min-h-13 text-base"
            >
              {enviando ? "Agregando..." : `Agregar (${String(seleccion.length)})`}
            </Button>
          </div>
        ) : hoja?.modo === "marcador" ? (
          <div className="flex flex-col gap-2">
            {ofreceGoles ? botonesEvento() : null}
            <p className="text-sm font-medium text-stone-600">Eventos del equipo</p>
            {eventosSoloMarcador.length === 0 ? (
              <p className="text-sm text-stone-500">Sin eventos cargados.</p>
            ) : (
              <ul className="flex flex-col gap-1">
                {[...eventosSoloMarcador].reverse().map((e) => (
                  <li key={e.id} className="flex items-center justify-between bg-white border border-stone-200 rounded-lg px-3 min-h-11">
                    <span className="text-sm">
                      {TIPO_TXT[e.tipo]}
                      {e.minuto !== null ? ` ${e.minuto.toString()}'` : ""}
                    </span>
                    <button
                      type="button"
                      aria-label={`Borrar ${TIPO_TXT[e.tipo]} de ${nombreEquipo(e.equipoId)}`}
                      onClick={() => void borrar(e.id)}
                      className="min-h-11 px-2 text-red-700 font-bold"
                    >
                      ×
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        ) : hoja?.modo === "agregar" ? (
          <div className="flex flex-col gap-2">
            {ofreceGoles ? botonesEvento() : null}
            {avisoQuitar ? <p className="text-red-700">{avisoQuitar}</p> : null}
            {estadoPartido === "finalizado" && hoja.convocado ? (
              <div className="flex gap-2">
                {hoja.jugadorId === mvpJugadorId ? (
                  <button
                    type="button"
                    disabled={enviandoMvp}
                    onClick={() => void registrarMvp(null)}
                    className="min-h-11 flex-1 rounded-lg border border-neutral-300 px-2 text-sm disabled:opacity-50"
                  >
                    Quitar MVP
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={enviandoMvp}
                    onClick={() => void registrarMvp(hoja.jugadorId)}
                    className="min-h-11 flex-1 rounded-lg bg-energia-400 px-2 text-sm font-bold text-stone-900 disabled:opacity-50"
                  >
                    Marcar MVP
                  </button>
                )}
              </div>
            ) : null}
            {errorMvp ? <p className="text-red-700">{errorMvp}</p> : null}
            {confirmarQuitar === hoja.convocatoriaId ? (
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => void quitar()}
                  className="min-h-11 flex-1 rounded-lg bg-red-700 px-2 font-bold text-white text-sm"
                >
                  Confirmar
                </button>
                <button
                  type="button"
                  onClick={() => { setConfirmarQuitar(null); }}
                  className="min-h-11 flex-1 rounded-lg border border-neutral-300 px-2 text-sm"
                >
                  No
                </button>
              </div>
            ) : (
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={enviando}
                  onClick={() => void marcarAusente()}
                  className="min-h-11 flex-1 rounded-lg border border-neutral-300 px-2 text-sm underline disabled:opacity-50"
                >
                  {hoja.convocado ? "Ausente" : "Presente"}
                </button>
                <button
                  type="button"
                  onClick={() => void quitar()}
                  className="min-h-11 flex-1 rounded-lg border border-neutral-300 px-2 text-red-700 text-sm"
                >
                  Desconvocar
                </button>
              </div>
            )}
          </div>
        ) : null}
      </Sheet>

      {deshacerId ? <Toast texto={deshacerTipo !== null && esTarjeta(deshacerTipo) ? "Tarjeta registrada" : "Gol registrado"} accionTxt="Deshacer" onAccion={() => { void deshacer(); }} /> : null}
      {avisoAgregados && !deshacerId ? (
        <Toast texto={avisoAgregados} accionTxt="OK" onAccion={() => { setAvisoAgregados(null); }} />
      ) : null}
    </div>
  );
}
