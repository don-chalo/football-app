import { useState, type JSX } from "react";
import { mensajeError } from "../api/client";
import { services } from "../api/services";
import type { Convocatoria, Jugador } from "../api/types";
import { POSICIONES } from "../api/types";
import { AlineacionError, generarAlineacion, MIN_JUGADORES_TOTAL, ORDEN_LINEAS, type Alineacion, type LadoAlineacion } from "../utils/alineacion";
import { Badge, Button, Input, Sheet } from "./ui";
import { EditIcon } from "./icons/EditIcon";
import { ReloadIcon } from "./icons/ReloadIcon";
import { SaveIcon } from "./icons/SaveIcon";
import { SpinnerIcon } from "./icons/SpinnerIcon";

const ETIQUETA_LINEA: Record<(typeof ORDEN_LINEAS)[number], string> = {
  arquero: "Arquero",
  defensa: "Defensas",
  mediocampista: "Mediocampistas",
  delantero: "Delanteros",
};

interface Props {
  partidoId: string;
  localId: string;
  visitaId: string;
  convocatorias: Convocatoria[];
  /** Catálogo de jugadores con sus posiciones (HU-POS-01). */
  jugadores: Jugador[];
  nombreEquipo: (id: string) => string;
  onCambio: () => void;
}

type Paso = "cerrado" | "seleccion" | "sugerencia";

function avisoSinPosiciones(n: number): string {
  return n === 1
    ? "1 jugador sin posiciones no puede ser alineado."
    : `${String(n)} jugadores sin posiciones no pueden ser alineados.`;
}

function abreviatura(posicion: (typeof POSICIONES)[number]["posicion"]): string {
  return POSICIONES.find((p) => p.posicion === posicion)?.abreviatura ?? "";
}

/**
 * HU-ALN-01: link "Alinear automáticamente" para partidos programados.
 * Sin convocatorias abre la selección de jugadores; con convocatorias genera directo.
 * La sugerencia se muestra en una Sheet con "Nueva alineación", "Guardar" y X.
 */
export function AlineacionAutomatica({ partidoId, localId, visitaId, convocatorias, jugadores, nombreEquipo, onCambio }: Props): JSX.Element {
  const [paso, setPaso] = useState<Paso>("cerrado");
  const [seleccion, setSeleccion] = useState<string[]>([]);
  const [filtro, setFiltro] = useState("");
  const [candidatos, setCandidatos] = useState<Jugador[]>([]);
  const [alineacion, setAlineacion] = useState<Alineacion | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [guardando, setGuardando] = useState(false);
  const [errorGuardar, setErrorGuardar] = useState<unknown>(null);

  const sinPosiciones = jugadores.filter((j) => j.posiciones.length === 0);
  const alineables = jugadores.filter((j) => j.posiciones.length > 0);
  const filtroNorm = filtro.trim().toLowerCase();
  const filtrados = filtroNorm === "" ? alineables : alineables.filter((j) => j.nombre.toLowerCase().includes(filtroNorm));

  function cerrar(): void {
    setPaso("cerrado");
    setSeleccion([]);
    setFiltro("");
    setCandidatos([]);
    setAlineacion(null);
    setError(null);
    setErrorGuardar(null);
  }

  function generar(lista: Jugador[], previa?: string): void {
    try {
      const nueva = generarAlineacion(lista, { previa });
      setCandidatos(lista);
      setAlineacion(nueva);
      setErrorGuardar(null);
      setError(null);
      setPaso("sugerencia");
    } catch (err) {
      setError(err instanceof AlineacionError ? err.message : "No se pudo generar la alineación.");
    }
  }

  function iniciar(): void {
    setError(null);
    if (convocatorias.length === 0) {
      setSeleccion([]);
      setFiltro("");
      setPaso("seleccion");
      return;
    }
    const convocados = convocatorias
      .map((c) => jugadores.find((j) => j.id === c.jugadorId))
      .filter((j): j is Jugador => j !== undefined);
    generar(convocados.filter((j) => j.posiciones.length > 0));
  }

  function continuarSeleccion(): void {
    const elegidos = jugadores.filter((j) => seleccion.includes(j.id));
    generar(elegidos);
  }

  function alternarSeleccion(id: string): void {
    setSeleccion((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  }

  async function guardar(): Promise<void> {
    if (!alineacion || guardando) return;
    setGuardando(true);
    setErrorGuardar(null);
    const lista = [
      ...ladoALista(alineacion.lados[0], localId),
      ...ladoALista(alineacion.lados[1], visitaId),
    ];
    try {
      await services.convocatorias.reemplazar(partidoId, lista);
      cerrar();
      onCambio();
    } catch (err) {
      setErrorGuardar(err);
    } finally {
      setGuardando(false);
    }
  }

  const titulo = paso === "seleccion" ? "Seleccionar jugadores" : "Alineación sugerida";
  const convocadosSinPosiciones = convocatorias.filter((c) => jugadores.find((j) => j.id === c.jugadorId)?.posiciones.length === 0).length;

  return (
    <>
      <button
        type="button"
        onClick={iniciar}
        className="min-h-11 w-full text-left font-medium text-cancha-700 underline"
      >
        Alinear automáticamente
      </button>
      {error && paso === "cerrado" ? <p className="text-red-700">{error}</p> : null}

      <Sheet
        open={paso !== "cerrado"}
        onOpenChange={(v) => { if (!v) cerrar(); }}
        title={titulo}
        conCerrar
      >
        {paso === "seleccion" ? (
          <div className="flex flex-col gap-2">
            {sinPosiciones.length > 0 ? <p className="text-sm text-stone-600">{avisoSinPosiciones(sinPosiciones.length)}</p> : null}
            <Input
              aria-label="Filtrar jugadores por nombre"
              placeholder="Filtrar por nombre"
              value={filtro}
              onChange={(e) => { setFiltro(e.target.value); }}
            />
            {filtrados.length === 0 ? (
              <p className="text-sm text-stone-500">{alineables.length === 0 ? "Sin jugadores disponibles." : "Sin coincidencias."}</p>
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
            {error ? <p className="text-red-700">{error}</p> : null}
            <Button
              disabled={seleccion.length < MIN_JUGADORES_TOTAL}
              onClick={continuarSeleccion}
              className="min-h-13 text-base"
            >
              {`Continuar (${String(seleccion.length)})`}
            </Button>
          </div>
        ) : null}

        {paso === "sugerencia" && alineacion ? (
          <div className="flex flex-col gap-4">
            {convocadosSinPosiciones > 0 ? (
              <p className="text-sm text-stone-600">
                {avisoSinPosiciones(convocadosSinPosiciones)} Quedarán fuera de la convocatoria al guardar.
              </p>
            ) : null}
            <h3 className="font-bold text-center">{nombreEquipo(localId)}: {String(alineacion.lados[0].suma)} pts</h3>
            <div className="relative flex flex-col gap-4 rounded-lg bg-emerald-700 p-4 text-white overflow-hidden">
              {/* Líneas de cancha: borde, medio campo y círculo central */}
              <div aria-hidden="true" className="pointer-events-none absolute inset-2 border-2 border-white/40 rounded-sm" />
              <div aria-hidden="true" className="pointer-events-none absolute left-2 right-2 top-1/2 h-0.5 -translate-y-1/2 bg-white/40" />
              <div aria-hidden="true" className="pointer-events-none absolute left-1/2 top-1/2 size-24 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white/40" />
              {/* Área grande (penal) y área chica (meta) del arco superior y del inferior */}
              <div aria-hidden="true" className="pointer-events-none absolute left-1/2 top-2 h-[16%] w-[60%] -translate-x-1/2 border-2 border-t-0 border-white/40" />
              <div aria-hidden="true" className="pointer-events-none absolute left-1/2 top-2 h-[6%] w-[30%] -translate-x-1/2 border-2 border-t-0 border-white/40" />
              <div aria-hidden="true" className="pointer-events-none absolute bottom-2 left-1/2 h-[16%] w-[60%] -translate-x-1/2 border-2 border-b-0 border-white/40" />
              <div aria-hidden="true" className="pointer-events-none absolute bottom-2 left-1/2 h-[6%] w-[30%] -translate-x-1/2 border-2 border-b-0 border-white/40" />
              {[
                { id: localId, lado: alineacion.lados[0] },
                { id: visitaId, lado: alineacion.lados[1] },
              ].map(({ id, lado }, index) => (
                <section key={id} className="relative flex flex-col gap-2">
                  {(index === 1 ? [...ORDEN_LINEAS].reverse() : ORDEN_LINEAS).map((linea) => (
                    <div key={linea} className="flex flex-col gap-1">
                      <p className="text-xs uppercase text-white/80 text-center">{ETIQUETA_LINEA[linea]}</p>
                      <div className="flex flex-wrap gap-2 justify-center">
                        {lado.lineas[linea].map((u) => (
                          <Badge key={u.jugadorId} tono="marcador">{`${u.nombre} · ${abreviatura(u.posicion)} ${String(u.evaluacion)}`}</Badge>
                        ))}
                      </div>
                    </div>
                  ))}
                </section>
              ))}
            </div>
            <h3 className="font-bold text-center">{nombreEquipo(visitaId)}: {String(alineacion.lados[1].suma)} pts</h3>
            {error ? <p className="text-red-700">{error}</p> : null}
            {errorGuardar ? <p className="text-red-700">{mensajeError(errorGuardar)}</p> : null}
            <div className="flex gap-2">
              <Button variant="ghost" className="flex-1 border border-cancha-600" disabled={guardando} aria-label="Cambiar jugadores" title="Cambiar jugadores" onClick={() => {setErrorGuardar(null);setPaso("seleccion");}}>
                <EditIcon />
              </Button>
              <Button variant="ghost" className="flex-1 border border-cancha-600" disabled={guardando} aria-label="Nueva alineación" title="Nueva alineación" onClick={() => { setErrorGuardar(null); generar(candidatos, alineacion.firma); }}>
                <ReloadIcon />
              </Button>
              <Button className="flex-1" disabled={guardando} aria-label="Guardar" aria-busy={guardando} title={guardando ? "Guardando..." : "Guardar"} onClick={() => void guardar()}>
                {guardando ? <SpinnerIcon /> : <SaveIcon />}
              </Button>
            </div>
          </div>
        ) : null}
      </Sheet>
    </>
  );
}

function ladoALista(lado: LadoAlineacion, equipoId: string): Array<{ jugadorId: string; equipoId: string }> {
  return ORDEN_LINEAS.flatMap((linea) => lado.lineas[linea].map((u) => ({ jugadorId: u.jugadorId, equipoId })));
}
