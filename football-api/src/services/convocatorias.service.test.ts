import { beforeEach, describe, expect, it } from "vitest";
import { FakeConvocatorias, FakeEquipos, FakeJugadores, FakeLigas, FakePartidos, resetIds } from "../testing/fakes";
import { convocatoriaReemplazoSchema } from "../http/schemas";
import { createConvocatoriasService } from "./convocatorias.service";
import { createPartidosService } from "./partidos.service";

function setup() {
  const ligas = new FakeLigas();
  const equipos = new FakeEquipos();
  const jugadores = new FakeJugadores();
  const partidos = new FakePartidos();
  const conv = new FakeConvocatorias();
  const cast = (x: unknown) => x as never;
  const psvc = createPartidosService({ partidos: cast(partidos), ligas: cast(ligas), equipos: cast(equipos), convocatorias: cast(conv), eventos: cast({ listByPartido: async () => [], listByPartidos: async () => [] }) });
  const csvc = createConvocatoriasService({ convocatorias: cast(conv), partidos: cast(partidos), jugadores: cast(jugadores), equipos: cast(equipos) });
  return { ligas, equipos, jugadores, partidos, conv, psvc, csvc };
}

async function base() {
  const s = setup();
  const liga = await s.ligas.create({ nombre: "L", formato: "liga" });
  const a = await s.equipos.create("A");
  const b = await s.equipos.create("B");
  const c = await s.equipos.create("C");
  const p = await s.psvc.create({ ligaId: liga.id, localId: a.id, visitaId: b.id, fecha: "2026-03-01T15:00:00Z" });
  return { ...s, a, b, c, p };
}

describe("reemplazo de convocatorias (PUT)", () => {
  beforeEach(() => resetIds());

  it("reemplaza el conjunto: quita, cambia de equipo y crea; conserva auditoría de los que se mantienen", async () => {
    const t = await base();
    const j1 = await t.jugadores.create("Uno");
    const j2 = await t.jugadores.create("Dos");
    const j3 = await t.jugadores.create("Tres");
    const previa1 = await t.csvc.convocar(t.p.id, j1.id, t.a.id);
    await t.csvc.convocar(t.p.id, j2.id, t.a.id);
    await t.csvc.convocar(t.p.id, j3.id, t.b.id);

    const r = await t.csvc.reemplazar(t.p.id, [
      { jugadorId: j1.id, equipoId: t.b.id },
      { jugadorId: j2.id, equipoId: t.a.id },
    ]);

    expect(r).toHaveLength(2);
    expect(r.find((c) => c.jugadorId === j1.id)).toMatchObject({ equipoId: t.b.id, id: previa1.id });
    expect(r.find((c) => c.jugadorId === j3.id)).toBeUndefined();
    expect((await t.csvc.list(t.p.id)).map((c) => c.jugadorId).sort()).toEqual([j1.id, j2.id].sort());
  });

  it("crea las nuevas convocatorias como convocado", async () => {
    const t = await base();
    const j1 = await t.jugadores.create("Uno");
    const r = await t.csvc.reemplazar(t.p.id, [{ jugadorId: j1.id, equipoId: t.a.id }]);
    expect(r[0]).toMatchObject({ estado: "convocado", equipoId: t.a.id, partidoId: t.p.id });
  });

  it("con lista vacía quita todas las convocatorias", async () => {
    const t = await base();
    const j1 = await t.jugadores.create("Uno");
    await t.csvc.convocar(t.p.id, j1.id, t.a.id);
    expect(await t.csvc.reemplazar(t.p.id, [])).toEqual([]);
  });

  it("rechaza un equipo que no es local ni visita y no toca nada", async () => {
    const t = await base();
    const j1 = await t.jugadores.create("Uno");
    const j2 = await t.jugadores.create("Dos");
    await t.csvc.convocar(t.p.id, j1.id, t.a.id);
    await expect(t.csvc.reemplazar(t.p.id, [
      { jugadorId: j2.id, equipoId: t.a.id },
      { jugadorId: j1.id, equipoId: t.c.id },
    ])).rejects.toMatchObject({ status: 422 });
    const actual = await t.csvc.list(t.p.id);
    expect(actual).toHaveLength(1);
    expect(actual[0]).toMatchObject({ jugadorId: j1.id, equipoId: t.a.id });
  });

  it("rechaza jugadores duplicados", async () => {
    const t = await base();
    const j1 = await t.jugadores.create("Uno");
    await expect(t.csvc.reemplazar(t.p.id, [
      { jugadorId: j1.id, equipoId: t.a.id },
      { jugadorId: j1.id, equipoId: t.b.id },
    ])).rejects.toMatchObject({ status: 422 });
    expect(await t.csvc.list(t.p.id)).toEqual([]);
  });

  it("rechaza jugadores inexistentes sin modificar lo previo", async () => {
    const t = await base();
    const j1 = await t.jugadores.create("Uno");
    await t.csvc.convocar(t.p.id, j1.id, t.a.id);
    await expect(t.csvc.reemplazar(t.p.id, [
      { jugadorId: "000000000000000000000000", equipoId: t.a.id },
    ])).rejects.toMatchObject({ status: 404 });
    expect(await t.csvc.list(t.p.id)).toHaveLength(1);
  });

  it("rechaza partidos que no están programados", async () => {
    const t = await base();
    const j1 = await t.jugadores.create("Uno");
    await t.partidos.update(t.p.id, { estado: "en_juego" });
    await expect(t.csvc.reemplazar(t.p.id, [{ jugadorId: j1.id, equipoId: t.a.id }])).rejects.toMatchObject({ status: 422 });
    expect(await t.csvc.list(t.p.id)).toEqual([]);
  });

  it("404 si el partido no existe", async () => {
    const t = await base();
    await expect(t.csvc.reemplazar("000000000000000000000000", [])).rejects.toMatchObject({ status: 404 });
  });

  it("schema: acepta lista válida y rechaza jugadores repetidos o body inválido", () => {
    const a = "65a000000000000000000001";
    const b = "65a000000000000000000002";
    const e = "65a000000000000000000003";
    expect(convocatoriaReemplazoSchema.parse({ convocatorias: [{ jugadorId: a, equipoId: e }] }).convocatorias).toHaveLength(1);
    expect(() => convocatoriaReemplazoSchema.parse({ convocatorias: [{ jugadorId: a, equipoId: e }, { jugadorId: a, equipoId: b }] })).toThrow();
    expect(() => convocatoriaReemplazoSchema.parse({ convocatorias: [{ jugadorId: "no-id", equipoId: e }] })).toThrow();
    expect(() => convocatoriaReemplazoSchema.parse({})).toThrow();
  });
});
