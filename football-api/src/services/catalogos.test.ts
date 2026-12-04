import { beforeEach, describe, expect, it } from "vitest";
import { FakeEquipos, FakeJugadores, FakeLigas, resetIds } from "../testing/fakes";
import { createLigasService } from "./ligas.service";
import { createEquiposService, createJugadoresService } from "./catalogos.service";
import type { MongooseEquiposRepo, MongooseJugadoresRepo, MongooseLigasRepo } from "../repositories/catalogos.repository";

beforeEach(() => resetIds());

describe("ligas", () => {
  it("crea liga y copa 201, formato invalido 400", async () => {
    const repo = new FakeLigas() as unknown as MongooseLigasRepo;
    const svc = createLigasService({ ligas: repo });
    expect((await svc.create({ nombre: "Apertura", formato: "liga" })).formato).toBe("liga");
    expect((await svc.create({ nombre: "Copa", formato: "copa", idaVuelta: true })).idaVuelta).toBe(true);
    await expect(svc.create({ nombre: "X", formato: "torneo" as never })).rejects.toMatchObject({ status: 400 });
  });
  it("liga fuerza idaVuelta=false", async () => {
    const repo = new FakeLigas() as unknown as MongooseLigasRepo;
    const l = await createLigasService({ ligas: repo }).create({ nombre: "A", formato: "liga", idaVuelta: true });
    expect(l.idaVuelta).toBe(false);
  });
});

describe("equipos", () => {
  it("crea 201 y duplicado case-insensitive 409", async () => {
    const repo = new FakeEquipos() as unknown as MongooseEquiposRepo;
    const svc = createEquiposService(repo);
    await svc.create("Los Pibes");
    await expect(svc.create("los pibes")).rejects.toMatchObject({ status: 409 });
  });
});

describe("jugadores bulk", () => {
  it("crea 3 ok y reporta duplicados sin rollback", async () => {
    const repo = new FakeJugadores() as unknown as MongooseJugadoresRepo;
    const svc = createJugadoresService(repo);
    await svc.create("Existente");
    const r = await svc.bulk(["Juan", "Pedro", "Existente", "juan", "  "]);
    expect(r.creados.map((j) => j.nombre)).toEqual(["Juan", "Pedro"]);
    expect(r.errores).toHaveLength(3);
  });
});

describe("jugadores update (HU-POS-01)", () => {
  it("guarda nombre y posiciones con evaluación; sin posiciones en el jugador heredado devuelve arreglo vacío", async () => {
    const repo = new FakeJugadores() as unknown as MongooseJugadoresRepo;
    const svc = createJugadoresService(repo);
    const j = await svc.create("Juan");
    expect(j.posiciones).toEqual([]);
    const updated = await svc.update(j.id, { nombre: "Juan Carlos", posiciones: [{ posicion: "delantero", evaluacion: 7 }, { posicion: "defensa", evaluacion: 8 }] });
    expect(updated.nombre).toBe("Juan Carlos");
    expect(updated.posiciones).toEqual([{ posicion: "delantero", evaluacion: 7 }, { posicion: "defensa", evaluacion: 8 }]);
  });
  it("rechaza sin posiciones, sin evaluación, decimal, fuera de rango y duplicadas", async () => {
    const repo = new FakeJugadores() as unknown as MongooseJugadoresRepo;
    const svc = createJugadoresService(repo);
    const j = await svc.create("Juan");
    await expect(svc.update(j.id, { nombre: "Juan", posiciones: [] })).rejects.toMatchObject({ status: 400 });
    await expect(svc.update(j.id, { nombre: "Juan", posiciones: [{ posicion: "defensa", evaluacion: 7.5 }] })).rejects.toMatchObject({ status: 400 });
    await expect(svc.update(j.id, { nombre: "Juan", posiciones: [{ posicion: "defensa", evaluacion: 0 }] })).rejects.toMatchObject({ status: 400 });
    await expect(svc.update(j.id, { nombre: "Juan", posiciones: [{ posicion: "defensa", evaluacion: 11 }] })).rejects.toMatchObject({ status: 400 });
    await expect(svc.update(j.id, { nombre: "Juan", posiciones: [{ posicion: "defensa", evaluacion: 7 }, { posicion: "defensa", evaluacion: 5 }] })).rejects.toMatchObject({ status: 400 });
    await expect(svc.update(j.id, { nombre: "Juan", posiciones: [{ posicion: "portero" as never, evaluacion: 7 }] })).rejects.toMatchObject({ status: 400 });
  });
  it("nombre duplicado (case-insensitive) sigue dando 409 y PATCH sin posiciones conserva las existentes", async () => {
    const repo = new FakeJugadores() as unknown as MongooseJugadoresRepo;
    const svc = createJugadoresService(repo);
    const j = await svc.create("Juan");
    await svc.create("Pedro");
    await expect(svc.update(j.id, { nombre: "pedro", posiciones: [{ posicion: "arquero", evaluacion: 9 }] })).rejects.toMatchObject({ status: 409 });
    const withPos = await svc.update(j.id, { nombre: "Juan", posiciones: [{ posicion: "arquero", evaluacion: 9 }] });
    const renamed = await svc.update(j.id, { nombre: "Juan P." });
    expect(renamed.posiciones).toEqual(withPos.posiciones);
    await expect(svc.update(j.id, { nombre: "" })).rejects.toMatchObject({ status: 400 });
  });
});

describe("buscar por ids", () => {
  it("jugadores: devuelve solo los pedidos, sin duplicados, ordenados por nombre", async () => {
    const repo = new FakeJugadores() as unknown as MongooseJugadoresRepo;
    const svc = createJugadoresService(repo);
    const z = await svc.create("Zeta");
    const a = await svc.create("Alfa");
    await svc.create("Otro");
    const r = await svc.buscar([z.id, a.id, z.id]);
    expect(r.map((j) => j.nombre)).toEqual(["Alfa", "Zeta"]);
  });
  it("equipos: ids inexistentes se omiten", async () => {
    const repo = new FakeEquipos() as unknown as MongooseEquiposRepo;
    const svc = createEquiposService(repo);
    const a = await svc.create("A");
    expect(await svc.buscar([a.id, "666666666666666666666666"])).toEqual([a]);
  });
  it("lista vacia devuelve [] sin consultar", async () => {
    const repo = new FakeEquipos() as unknown as MongooseEquiposRepo;
    expect(await createEquiposService(repo).buscar([])).toEqual([]);
  });
});
