import { badRequest, conflict, notFound } from "../http/errors";
import type { MongooseEquiposRepo, MongooseJugadoresRepo } from "../repositories/catalogos.repository";
import { isDuplicateError } from "./users.service";
import { POSICIONES, POSICION_NOMBRE, type Posicion, type PosicionJugador } from "../domain/types";
import type { Equipo, Jugador } from "../repositories/types";

/** Valida posiciones+evaluaciones (HU-POS-01). Devuelve la lista normalizada. */
export function validarPosiciones(input: unknown): PosicionJugador[] {
  if (!Array.isArray(input) || input.length === 0) throw badRequest("El jugador debe tener al menos una posición.");
  const vistas = new Set<string>();
  return input.map((raw) => {
    const p = raw as { posicion?: unknown; evaluacion?: unknown } | null;
    if (!p || typeof p.posicion !== "string" || !(POSICIONES as readonly string[]).includes(p.posicion)) throw badRequest("Posición inválida.");
    const posicion = p.posicion as Posicion;
    const nombrePos = POSICION_NOMBRE[posicion];
    if (vistas.has(posicion)) throw badRequest(`Posición duplicada: ${nombrePos}.`);
    vistas.add(posicion);
    if (p.evaluacion === undefined || p.evaluacion === null) throw badRequest(`Debe ingresar la evaluación para la posición ${nombrePos}.`);
    if (typeof p.evaluacion !== "number" || !Number.isInteger(p.evaluacion) || p.evaluacion < 1 || p.evaluacion > 10) {
      throw badRequest(`La evaluación de ${nombrePos} debe ser un número entero entre 1 y 10.`);
    }
    return { posicion, evaluacion: p.evaluacion };
  });
}

function nombreValido(nombre: string): string {
  const n = nombre.trim();
  if (!n) throw badRequest("Nombre requerido");
  return n;
}

export function createEquiposService(equipos: MongooseEquiposRepo) {
  return {
    async create(nombre: string): Promise<Equipo> {
      const n = nombreValido(nombre);
      if (await equipos.findByNombre(n)) throw conflict("Nombre en uso");
      try {
        return await equipos.create(n);
      } catch (err) {
        if (isDuplicateError(err)) throw conflict("Nombre en uso");
        throw err;
      }
    },
    list(): Promise<Equipo[]> {
      return equipos.list();
    },
    async buscar(ids: string[]): Promise<Equipo[]> {
      const unicos = [...new Set(ids)];
      return unicos.length === 0 ? [] : equipos.findByIds(unicos);
    },
    async get(id: string): Promise<Equipo> {
      const e = await equipos.findById(id);
      if (!e) throw notFound("Equipo");
      return e;
    },
    async update(id: string, nombre: string): Promise<Equipo> {
      const n = nombreValido(nombre);
      const current = await equipos.findById(id);
      if (!current) throw notFound("Equipo");
      const otro = await equipos.findByNombre(n);
      if (otro && otro.id !== id) throw conflict("Nombre en uso");
      try {
        const updated = await equipos.update(id, n);
        if (!updated) throw notFound("Equipo");
        return updated;
      } catch (err) {
        if (isDuplicateError(err)) throw conflict("Nombre en uso");
        throw err;
      }
    },
    async remove(id: string): Promise<void> {
      if (!(await equipos.remove(id))) throw notFound("Equipo");
    },
  };
}

export interface BulkResult {
  creados: Jugador[];
  errores: Array<{ nombre: string; motivo: string }>;
}

export function createJugadoresService(jugadores: MongooseJugadoresRepo) {
  async function createOne(nombre: string): Promise<Jugador> {
    const n = nombreValido(nombre);
    if (await jugadores.findByNombre(n)) throw conflict("Nombre en uso");
    try {
      return await jugadores.create(n);
    } catch (err) {
      if (isDuplicateError(err)) throw conflict("Nombre en uso");
      throw err;
    }
  }

  return {
    create: createOne,
    async bulk(nombres: string[]): Promise<BulkResult> {
      const creados: Jugador[] = [];
      const errores: BulkResult["errores"] = [];
      const vistos = new Set<string>();
      for (const raw of nombres) {
        const n = raw.trim();
        if (!n) {
          errores.push({ nombre: raw, motivo: "Nombre requerido" });
          continue;
        }
        const key = n.toLocaleLowerCase("es");
        if (vistos.has(key)) {
          errores.push({ nombre: n, motivo: "Duplicado en el lote" });
          continue;
        }
        vistos.add(key);
        try {
          creados.push(await createOne(n));
        } catch {
          errores.push({ nombre: n, motivo: "Nombre en uso" });
        }
      }
      return { creados, errores };
    },
    list(): Promise<Jugador[]> {
      return jugadores.list();
    },
    async buscar(ids: string[]): Promise<Jugador[]> {
      const unicos = [...new Set(ids)];
      return unicos.length === 0 ? [] : jugadores.findByIds(unicos);
    },
    async get(id: string): Promise<Jugador> {
      const j = await jugadores.findById(id);
      if (!j) throw notFound("Jugador");
      return j;
    },
    async update(id: string, data: { nombre?: string; posiciones?: PosicionJugador[] }): Promise<Jugador> {
      const current = await jugadores.findById(id);
      if (!current) throw notFound("Jugador");
      const n = nombreValido(data.nombre ?? current.nombre);
      // En cualquier llamada, el resultado debe tener al menos una posición válida.
      const posiciones = validarPosiciones(data.posiciones ?? current.posiciones);
      const otro = await jugadores.findByNombre(n);
      if (otro && otro.id !== id) throw conflict("Nombre en uso");
      try {
        const updated = await jugadores.update(id, n, posiciones);
        if (!updated) throw notFound("Jugador");
        return updated;
      } catch (err) {
        if (isDuplicateError(err)) throw conflict("Nombre en uso");
        // Posible HttpError de validación: no convertirlo.
        if (err instanceof Error && "status" in err) throw err;
        throw err;
      }
    },
    async remove(id: string): Promise<void> {
      if (!(await jugadores.remove(id))) throw notFound("Jugador");
    },
  };
}
