import { beforeEach, describe, expect, it } from "vitest";
import { FakeConvocatorias, FakeEquipos, FakeEventos, FakeJugadores, FakeLigas, FakePartidos, resetIds } from "../testing/fakes";
import { buildJugadores } from "../domain/jugadores";
import { computeMarcador } from "../domain/marcador";
import type { ConvocatoriaBase, PartidoBase } from "../domain/types";
import { createConvocatoriasService } from "./convocatorias.service";
import { createEventosService } from "./eventos.service";
import { createPartidosService } from "./partidos.service";

function setup() {
  const ligas = new FakeLigas();
  const equipos = new FakeEquipos();
  const jugadores = new FakeJugadores();
  const partidos = new FakePartidos();
  const conv = new FakeConvocatorias();
  const evs = new FakeEventos();
  const cast = (x: unknown) => x as never;
  const psvc = createPartidosService({ partidos: cast(partidos), ligas: cast(ligas), equipos: cast(equipos), convocatorias: cast(conv), eventos: cast(evs) });
  const csvc = createConvocatoriasService({ convocatorias: cast(conv), partidos: cast(partidos), jugadores: cast(jugadores), equipos: cast(equipos) });
  const esvc = createEventosService({ eventos: cast(evs), convocatorias: cast(conv), partidos: cast(partidos) });
  return { ligas, equipos, jugadores, partidos, evs, psvc, csvc, esvc };
}

async function partidoProgramado(s: ReturnType<typeof setup>, localId: string, visitaId: string) {
  const liga = await s.ligas.create({ nombre: "L", formato: "liga" });
  return s.psvc.create({ ligaId: liga.id, localId, visitaId, fecha: "2026-03-01T15:00:00Z" });
}

/** Partido en_juego (salteando la validación de fecha, que no es objeto de esta HU). */
async function partidoEnJuego(s: ReturnType<typeof setup>, localId: string, visitaId: string) {
  const liga = await s.ligas.create({ nombre: "L", formato: "liga" });
  const p = await s.psvc.create({ ligaId: liga.id, localId, visitaId, fecha: "2026-03-01T15:00:00Z" });
  await s.partidos.update(p.id, { estado: "en_juego" });
  return p;
}

describe("HU-SMR-01: equipo solo marcador", () => {
  beforeEach(() => resetIds());

  it("evento sin jugador en equipo sin convocatoria se registra y suma al marcador (criterio 1 y 5)", async () => {
    const s = setup();
    const a = await s.equipos.create("A");
    const b = await s.equipos.create("B");
    const p = await partidoEnJuego(s, a.id, b.id);
    // Equipo B sin convocatorias: solo marcador.
    const ev = await s.esvc.registrar(p.id, { jugadorId: null, equipoId: b.id, tipo: "gol", minuto: 45 });
    expect(ev.jugadorId).toBeNull();
    const evs = await s.esvc.list(p.id);
    expect(computeMarcador(evs, a.id, b.id)).toEqual({ local: 0, visita: 1 });
  });

  it("autogol sin jugador suma al rival del equipo del evento (criterio 5)", async () => {
    const s = setup();
    const a = await s.equipos.create("A");
    const b = await s.equipos.create("B");
    const p = await partidoEnJuego(s, a.id, b.id);
    await s.esvc.registrar(p.id, { jugadorId: null, equipoId: b.id, tipo: "autogol" });
    const evs = await s.esvc.list(p.id);
    expect(computeMarcador(evs, a.id, b.id)).toEqual({ local: 1, visita: 0 });
  });

  it("ambos equipos solo marcador: el marcador se compone solo de eventos sin jugador (criterio 2)", async () => {
    const s = setup();
    const a = await s.equipos.create("A");
    const b = await s.equipos.create("B");
    const p = await partidoEnJuego(s, a.id, b.id);
    await s.esvc.registrar(p.id, { jugadorId: null, equipoId: a.id, tipo: "gol" });
    await s.esvc.registrar(p.id, { jugadorId: null, equipoId: a.id, tipo: "penal" });
    await s.esvc.registrar(p.id, { jugadorId: null, equipoId: b.id, tipo: "gol" });
    expect(computeMarcador(await s.esvc.list(p.id), a.id, b.id)).toEqual({ local: 2, visita: 1 });
  });

  it("evento sin jugador en equipo que tiene convocatorias responde 422 (criterio 10)", async () => {
    const s = setup();
    const a = await s.equipos.create("A");
    const b = await s.equipos.create("B");
    const j = await s.jugadores.create("Juan");
    const p = await partidoProgramado(s, a.id, b.id);
    await s.csvc.convocar(p.id, j.id, a.id);
    await s.partidos.update(p.id, { estado: "en_juego" });
    await expect(s.esvc.registrar(p.id, { jugadorId: null, equipoId: a.id, tipo: "gol" })).rejects.toMatchObject({ status: 422 });
    expect(await s.esvc.list(p.id)).toHaveLength(0);
  });

  it("evento con jugador en equipo solo marcador responde 422 (jugador no convocado)", async () => {
    const s = setup();
    const a = await s.equipos.create("A");
    const b = await s.equipos.create("B");
    const j = await s.jugadores.create("Juan");
    const p = await partidoEnJuego(s, a.id, b.id);
    await expect(s.esvc.registrar(p.id, { jugadorId: j.id, equipoId: b.id, tipo: "gol" })).rejects.toMatchObject({ status: 422 });
  });

  it("post-partido (finalizado) acepta evento sin jugador y sin minuto (criterio 6)", async () => {
    const s = setup();
    const a = await s.equipos.create("A");
    const b = await s.equipos.create("B");
    const p = await partidoEnJuego(s, a.id, b.id);
    await s.partidos.update(p.id, { estado: "finalizado" });
    const ev = await s.esvc.registrar(p.id, { jugadorId: null, equipoId: a.id, tipo: "gol", minuto: null });
    expect(ev.minuto).toBeNull();
    expect(computeMarcador(await s.esvc.list(p.id), a.id, b.id)).toEqual({ local: 1, visita: 0 });
  });

  it("no se pueden agregar convocatorias a un equipo solo marcador con el partido iniciado", async () => {
    const s = setup();
    const a = await s.equipos.create("A");
    const b = await s.equipos.create("B");
    const j = await s.jugadores.create("Juan");
    const k = await s.jugadores.create("Pedro");
    const p = await partidoEnJuego(s, a.id, b.id);
    await expect(s.csvc.convocar(p.id, j.id, b.id)).rejects.toMatchObject({ status: 422 });
    await expect(s.csvc.convocarLote(p.id, b.id, [k.id])).rejects.toMatchObject({ status: 422 });
  });

  it("equipo con convocatorias sigue pudiendo sumar jugadores en en_juego", async () => {
    const s = setup();
    const a = await s.equipos.create("A");
    const b = await s.equipos.create("B");
    const j = await s.jugadores.create("Juan");
    const k = await s.jugadores.create("Pedro");
    const p = await partidoProgramado(s, a.id, b.id);
    await s.csvc.convocar(p.id, j.id, a.id);
    await s.partidos.update(p.id, { estado: "en_juego" });
    await expect(s.csvc.convocarLote(p.id, a.id, [k.id])).resolves.toMatchObject({ creados: [expect.objectContaining({ jugadorId: k.id })] });
  });

  it("no se puede volver a null un evento de jugador si el equipo tiene convocatorias", async () => {
    const s = setup();
    const a = await s.equipos.create("A");
    const b = await s.equipos.create("B");
    const j = await s.jugadores.create("Juan");
    const p = await partidoProgramado(s, a.id, b.id);
    await s.csvc.convocar(p.id, j.id, a.id);
    await s.partidos.update(p.id, { estado: "en_juego" });
    const ev = await s.esvc.registrar(p.id, { jugadorId: j.id, equipoId: a.id, tipo: "gol" });
    await expect(s.esvc.actualizar(ev.id, { jugadorId: null })).rejects.toMatchObject({ status: 422 });
  });

  it("evento sin jugador se puede borrar (criterio 7)", async () => {
    const s = setup();
    const a = await s.equipos.create("A");
    const b = await s.equipos.create("B");
    const p = await partidoEnJuego(s, a.id, b.id);
    const ev = await s.esvc.registrar(p.id, { jugadorId: null, equipoId: a.id, tipo: "gol" });
    await s.esvc.remove(ev.id);
    expect(await s.esvc.list(p.id)).toHaveLength(0);
  });
});

describe("HU-SMR-01: estadisticas de jugadores", () => {
  it("goles y tarjetas sin jugador no se atribuyen a ningun jugador (criterio 11)", () => {
    const partido: PartidoBase = {
      id: "p1",
      ligaId: "l",
      localId: "A",
      visitaId: "B",
      fecha: new Date("2026-03-01T15:00:00Z"),
      estado: "finalizado",
      eventos: [
        { jugadorId: null, equipoId: "A", tipo: "gol" },
        { jugadorId: null, equipoId: "A", tipo: "amarilla" },
        { jugadorId: null, equipoId: "B", tipo: "roja" },
        { jugadorId: null, equipoId: "B", tipo: "autogol" },
      ],
    };
    const convs: ConvocatoriaBase[] = [{ partidoId: "p1", jugadorId: "j1", equipoId: "A", estado: "convocado" }];
    const filas = buildJugadores([partido], convs);
    expect(filas).toHaveLength(1);
    expect(filas[0]).toMatchObject({ jugadorId: "j1", goles: 0, autogoles: 0, amarillas: 0, rojas: 0, pj: 1 });
  });
});
