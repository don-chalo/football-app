import { describe, expect, it } from "vitest";
import type { Jugador, Posicion, PosicionJugador } from "../api/types";
import { AlineacionError, formacionesPorTamano, generarAlineacion, ORDEN_LINEAS, type Alineacion } from "./alineacion";

function jug(id: string, posiciones: Array<[Posicion, number]>): Jugador {
  return {
    id,
    nombre: `J${id}`,
    posiciones: posiciones.map(([posicion, evaluacion]): PosicionJugador => ({ posicion, evaluacion })),
  };
}

/** Generador determinístico (LCG) para que los tests sean reproducibles. */
function seeded(seed: number): () => number {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
}

/**
 * Plantel factible de n jugadores: 2 arqueros puros y el resto de campo
 * repartidos entre defensa, mediocampo y delantero (1 posición cada uno).
 */
function plantel(n: number, seed = 7): Jugador[] {
  const r = seeded(seed);
  const campo: Posicion[] = ["defensa", "mediocampista", "delantero"];
  return Array.from({ length: n }, (_, i) => {
    if (i < 2) return jug(`j${String(i)}`, [["arquero", 1 + Math.floor(r() * 10)]]);
    return jug(`j${String(i)}`, [[campo[(i - 2) % 3]!, 1 + Math.floor(r() * 10)]]);
  });
}

function ubicados(a: Alineacion) {
  return a.lados.flatMap((l) => ORDEN_LINEAS.flatMap((linea) => l.lineas[linea].map((u) => ({ ...u, linea }))));
}

function claveFormacion(a: Alineacion, lado: 0 | 1): string {
  const l = a.lados[lado]!;
  return `${String(l.lineas.defensa.length)}-${String(l.lineas.mediocampista.length)}-${String(l.lineas.delantero.length)}`;
}

describe("formacionesPorTamano", () => {
  it("7 jugadores: solo las 5 combinaciones cerradas", () => {
    expect(formacionesPorTamano(7)).toEqual([
      [2, 3, 1],
      [2, 2, 2],
      [3, 2, 1],
      [3, 1, 2],
      [2, 1, 3],
    ]);
  });
  it("5 y 6: al menos 1 de cada línea de campo", () => {
    for (const [d, m, f] of formacionesPorTamano(5)) {
      expect(d + m + f).toBe(4);
      expect(Math.min(d, m, f)).toBeGreaterThanOrEqual(1);
    }
    for (const [d, m, f] of formacionesPorTamano(6)) {
      expect(d + m + f).toBe(5);
      expect(Math.min(d, m, f)).toBeGreaterThanOrEqual(1);
    }
  });
  it("8 o más: al menos 2 defensas, 1 mediocampista y 1 delantero", () => {
    for (const [d, m, f] of formacionesPorTamano(9)) {
      expect(d + m + f).toBe(8);
      expect(d).toBeGreaterThanOrEqual(2);
      expect(m).toBeGreaterThanOrEqual(1);
      expect(f).toBeGreaterThanOrEqual(1);
    }
  });
});

describe("generarAlineacion", () => {
  it("rechaza menos de 10 jugadores alineables", () => {
    expect(() => generarAlineacion(plantel(9))).toThrow(AlineacionError);
    expect(() => generarAlineacion(plantel(9))).toThrow(/al menos 10 jugadores/);
  });

  it("excluye jugadores sin posiciones", () => {
    const a = generarAlineacion([...plantel(10), jug("sin", [])], { rnd: seeded(1) });
    expect(ubicados(a).map((u) => u.jugadorId)).not.toContain("sin");
    expect(ubicados(a)).toHaveLength(10);
  });

  it.each([10, 11, 12, 14, 16])("con %i jugadores: cada uno una sola vez, tamaños ±1, 1 arquero y formación válida", (n) => {
    const a = generarAlineacion(plantel(n, n), { rnd: seeded(n) });
    const todos = ubicados(a);
    expect(todos).toHaveLength(n);
    expect(new Set(todos.map((u) => u.jugadorId)).size).toBe(n);

    const tamanos = a.lados.map((l) => ORDEN_LINEAS.reduce((acc, linea) => acc + l.lineas[linea].length, 0));
    expect(Math.abs(tamanos[0]! - tamanos[1]!)).toBeLessThanOrEqual(1);
    expect(Math.min(...tamanos)).toBeGreaterThanOrEqual(5);

    for (const lado of [0, 1] as const) {
      const l = a.lados[lado]!;
      expect(l.lineas.arquero).toHaveLength(1);
      const tamano = tamanos[lado]!;
      const validas = formacionesPorTamano(tamano).map(([d, m, f]) => `${String(d)}-${String(m)}-${String(f)}`);
      expect(validas).toContain(claveFormacion(a, lado));
      expect(l.suma).toBe(ORDEN_LINEAS.reduce((acc, linea) => acc + l.lineas[linea].reduce((s, u) => s + u.evaluacion, 0), 0));
    }
  });

  it("cada jugador usa una posición cargada, salvo el arquero improvisado", () => {
    const js = plantel(12, 3);
    const a = generarAlineacion(js, { rnd: seeded(3) });
    const porId = new Map(js.map((j) => [j.id, j]));
    for (const u of ubicados(a)) {
      const j = porId.get(u.jugadorId)!;
      if (u.linea === "arquero" && u.posicion !== "arquero") {
        // Improvisado: muestra su mejor posición cargada.
        expect(j.posiciones).toContainEqual({ posicion: u.posicion, evaluacion: u.evaluacion });
      } else {
        expect(j.posiciones).toContainEqual({ posicion: u.posicion, evaluacion: u.evaluacion });
        expect(u.linea).toBe(u.posicion);
      }
    }
  });

  it("con una sola posición por jugador (total fijo), equilibra minimizando la diferencia (fuerza bruta)", () => {
    // Una posición por jugador: la suma total es fija, solo importa la partición.
    const pos: Posicion[] = ["arquero", "defensa", "defensa", "mediocampista", "mediocampista", "delantero", "delantero", "defensa", "mediocampista", "delantero"];
    const evals = [9, 8, 7, 7, 6, 5, 4, 3, 2, 1];
    const js = evals.map((e, i) => jug(`e${String(i)}`, [[pos[i]!, e]]));
    const a = generarAlineacion(js, { rnd: seeded(5) });
    expect(Math.abs(a.lados[0].suma - a.lados[1].suma)).toBe(minimaDiferencia(evals));
    expect(a.lados[0].suma + a.lados[1].suma).toBe(52);
  });

  it("maximiza la suma total usando la mejor posición de los polifuncionales", () => {
    // Jugadores polifuncionales: usar su mejor posición sube la suma total.
    // 10 jugadores idénticos en estructura: 10 en una línea y 1 en otra.
    // La alineación óptima usa el 10 de todos (suma total máxima) si la
    // formación lo permite: hay que proveer defensa/mediocampo/delantero.
    const js: Jugador[] = [];
    js.push(jug("a1", [["arquero", 5]]));
    js.push(jug("a2", [["arquero", 5]]));
    js.push(jug("m1", [["mediocampista", 9]]));
    js.push(jug("m2", [["mediocampista", 9]]));
    js.push(jug("f1", [["delantero", 9]]));
    js.push(jug("f2", [["delantero", 9]]));
    for (let i = 0; i < 6; i++) {
      js.push(jug(`p${String(i)}`, [["defensa", 10], ["mediocampista", 1]]));
    }
    const a = generarAlineacion(js, { rnd: seeded(11) });
    // Mediocampo y delantera ya están cubiertos por los jugadores puros, así que
    // el total máximo usa a los polifuncionales de defensa (10), no de mediocampo (1):
    // 2*5 (arqueros) + 2*9 (mediocampistas) + 2*9 (delanteros) + 6*10 (defensas) = 106.
    expect(a.lados[0].suma + a.lados[1].suma).toBe(106);
  });

  it("sin arqueros, improvisa con el peor jugador de cancha según su mejor posición", () => {
    // 10 jugadores de campo, sin arquero: cada equipo improvisa un arquero.
    // El peor por mejor evaluación es "peor" con max(DEL 6, MC 7, DEF 4) = 7.
    const js: Jugador[] = [
      jug("peor", [["delantero", 6], ["mediocampista", 7], ["defensa", 4]]),
      jug("d1", [["defensa", 9]]),
      jug("d2", [["defensa", 9]]),
      jug("d3", [["defensa", 9]]),
      jug("m1", [["mediocampista", 9]]),
      jug("m2", [["mediocampista", 9]]),
      jug("m3", [["mediocampista", 9]]),
      jug("f1", [["delantero", 9]]),
      jug("f2", [["delantero", 9]]),
      jug("f3", [["delantero", 9]]),
    ];
    const a = generarAlineacion(js, { rnd: seeded(1) });
    const arqs = a.lados.flatMap((l) => l.lineas.arquero);
    expect(arqs).toHaveLength(2);
    // "peor" (mejor nota 7) es el único candidato a improvisado de su equipo
    // si queda con los de nota 9; su badge muestra MC 7.
    const improvisado = arqs.find((u) => u.jugadorId === "peor");
    expect(improvisado).toMatchObject({ posicion: "mediocampista", evaluacion: 7, linea: "arquero" });
    // El otro arquero improvisado es uno de los de nota 9 (todos empatan en 9).
    expect(arqs.every((u) => u.posicion !== "arquero")).toBe(true);
    // El improvisado no cuenta como mediocampista: su equipo cumple el mínimo
    // de mediocampo con los demás jugadores.
    const ladoPeor = a.lados.find((l) => l.lineas.arquero.some((u) => u.jugadorId === "peor"))!;
    expect(ladoPeor.lineas.mediocampista.length).toBeGreaterThanOrEqual(1);
  });

  it("en empate de peor jugador, el improvisado es uno de los empatados (random)", () => {
    const js: Jugador[] = [
      jug("t1", [["defensa", 8], ["delantero", 5]]), // mejor 8
      jug("t2", [["mediocampista", 8], ["defensa", 3]]), // mejor 8
      jug("d1", [["defensa", 9]]),
      jug("d2", [["defensa", 9]]),
      jug("d3", [["defensa", 9]]),
      jug("m1", [["mediocampista", 9]]),
      jug("m2", [["mediocampista", 9]]),
      jug("m3", [["mediocampista", 9]]),
      jug("f1", [["delantero", 9]]),
      jug("f2", [["delantero", 9]]),
      jug("f3", [["delantero", 9]]),
      jug("f4", [["delantero", 9]]),
    ];
    const vistos = new Set<string>();
    for (let s = 0; s < 30; s++) {
      const a = generarAlineacion(js, { rnd: seeded(s) });
      for (const l of a.lados) {
        const arq = l.lineas.arquero[0]!;
        if (arq.posicion !== "arquero") vistos.add(arq.jugadorId);
        // Si hay improvisado, su mejor evaluación es la peor del equipo (8 o 9).
        expect(arq.evaluacion).toBeGreaterThanOrEqual(8);
      }
    }
    // Solo t1/t2 (mejor 8) pueden ser improvisados cuando están en el mismo
    // equipo que los de 9; al menos uno de ellos aparece como improvisado.
    expect([...vistos].some((id) => id === "t1" || id === "t2")).toBe(true);
  });

  it("la suma total manda sobre la diferencia: todos en su mejor posición aunque la diferencia suba", () => {
    // Plantel del caso Kevin: con el orden anterior (diferencia primero) Kevin
    // quedaba de MC 6 para lograr 52-52 (total 104). Con el orden actual es
    // el total (105) el que manda y la diferencia mínima alcanzable es 1.
    const js: Jugador[] = [
      jug("polo", [["arquero", 8]]),
      jug("chamo", [["defensa", 8]]),
      jug("chalo", [["defensa", 8]]),
      jug("loboh", [["mediocampista", 8]]),
      jug("fena", [["mediocampista", 7], ["delantero", 6]]),
      jug("denis", [["mediocampista", 5], ["defensa", 4]]),
      jug("lalo", [["delantero", 8]]),
      jug("javier", [["delantero", 8]]),
      jug("mauri", [["delantero", 8]]),
      jug("carlos", [["delantero", 7], ["mediocampista", 8]]),
      jug("kevin", [["delantero", 7], ["mediocampista", 6]]),
      jug("felipe", [["defensa", 8]]),
      jug("jj", [["defensa", 7]]),
      jug("ale", [["arquero", 7]]),
    ];
    for (let s = 0; s < 10; s++) {
      const a = generarAlineacion(js, { rnd: seeded(s) });
      expect(a.lados[0].suma + a.lados[1].suma).toBe(105);
      expect(Math.abs(a.lados[0].suma - a.lados[1].suma)).toBe(1);
      // Nadie pierde puntos: cada jugador está en su mejor posición.
      const mejorPorId = new Map(js.map((j) => [j.id, Math.max(...j.posiciones.map((p) => p.evaluacion))]));
      for (const u of ubicados(a)) {
        expect(u.evaluacion).toBe(mejorPorId.get(u.jugadorId));
      }
      // En particular, Kevin juega de delantero 7 (su mejor posición).
      const kevin = ubicados(a).find((u) => u.jugadorId === "kevin")!;
      expect(kevin).toMatchObject({ posicion: "delantero", evaluacion: 7 });
    }
  });

  it("a igual suma total, minimiza la peor pérdida individual antes que la diferencia", () => {
    // Dos alineaciones de total 74: la equilibrada 37-37 concentra la pérdida
    // en un jugador (5, p5 de DEF 4), mientras que la 36-38 la reparte
    // (4 y 1). El objetivo 3 (pérdidas) manda sobre el 4 (diferencia).
    const js: Jugador[] = [
      jug("a1", [["arquero", 8]]),
      jug("a2", [["arquero", 8]]),
      jug("p2", [["mediocampista", 10]]),
      jug("p3", [["delantero", 10], ["mediocampista", 9]]),
      jug("p4", [["delantero", 7], ["defensa", 6]]),
      jug("p5", [["mediocampista", 9], ["defensa", 4]]),
      jug("p6", [["mediocampista", 7]]),
      jug("p7", [["defensa", 5]]),
      jug("p8", [["mediocampista", 8], ["delantero", 3]]),
      jug("p9", [["mediocampista", 7], ["delantero", 3]]),
    ];
    for (let s = 0; s < 10; s++) {
      const a = generarAlineacion(js, { rnd: seeded(s) });
      expect(a.lados[0].suma + a.lados[1].suma).toBe(74);
      const mejorPorId = new Map(js.map((j) => [j.id, Math.max(...j.posiciones.map((p) => p.evaluacion))]));
      const perdidas = ubicados(a).map((u) => mejorPorId.get(u.jugadorId)! - u.evaluacion).sort((x, y) => y - x);
      // La peor pérdida es 4 (no 5) y la siguiente es 1: vector [4, 1, 0, ...].
      expect(perdidas.slice(0, 2)).toEqual([4, 1]);
      expect(Math.abs(a.lados[0].suma - a.lados[1].suma)).toBe(2);
    }
  });

  it("hay arqueros reales para ambos arcos: no se improvisa, aunque suba la diferencia", () => {
    // Regresión HU-ALN-01: Polo (polifuncional, mejor posición arquero 8) nunca
    // era arquero porque la partición con arco improvisado equilibraba 52-52.
    // Con dos arqueros reales disponibles, ambos deben ocupar el arco.
    const js: Jugador[] = [
      jug("chamo", [["defensa", 8]]),
      jug("herrera", [["arquero", 7]]),
      jug("chalo", [["defensa", 8]]),
      jug("edi", [["mediocampista", 8]]),
      jug("felipe", [["defensa", 8]]),
      jug("jj", [["defensa", 7]]),
      jug("javier", [["delantero", 8]]),
      jug("jose", [["mediocampista", 7]]),
      jug("lalo", [["delantero", 8]]),
      jug("loboh", [["mediocampista", 8]]),
      jug("mauri", [["delantero", 8]]),
      jug("polo", [["mediocampista", 7], ["defensa", 6], ["arquero", 8]]),
      jug("alvaroF", [["defensa", 6]]),
      jug("alvaroG", [["mediocampista", 6]]),
    ];
    for (let s = 0; s < 10; s++) {
      const a = generarAlineacion(js, { rnd: seeded(s) });
      const arqs = a.lados.flatMap((l) => l.lineas.arquero);
      expect(arqs).toHaveLength(2);
      // Ningún arco improvisado: ambos son arqueros reales.
      expect(arqs.every((u) => u.posicion === "arquero")).toBe(true);
      expect(arqs.map((u) => u.jugadorId).sort()).toEqual(["herrera", "polo"]);
      // Óptimo entre las soluciones sin improvisar: todos en su mejor posición
      // (total 105, impar) y diferencia mínima 1.
      expect(a.lados[0].suma + a.lados[1].suma).toBe(105);
      expect(Math.abs(a.lados[0].suma - a.lados[1].suma)).toBe(1);
    }
  });

  it("un solo arquero real: cubre un arco y el otro se improvisa", () => {
    const js: Jugador[] = [
      jug("a1", [["arquero", 7]]),
      ...Array.from({ length: 4 }, (_, i) => jug(`d${String(i)}`, [["defensa", 6]])),
      ...Array.from({ length: 4 }, (_, i) => jug(`m${String(i)}`, [["mediocampista", 6]])),
      ...Array.from({ length: 4 }, (_, i) => jug(`f${String(i)}`, [["delantero", 6]])),
    ];
    const a = generarAlineacion(js, { rnd: seeded(1) });
    const reales = a.lados.filter((l) => l.lineas.arquero[0]?.posicion === "arquero");
    expect(reales).toHaveLength(1);
    expect(a.lados.flatMap((l) => l.lineas.arquero).some((u) => u.jugadorId === "a1")).toBe(true);
  });

  it("sin fallback por adyacencia: si no hay delanteros, no se puede alinear", () => {
    const js: Jugador[] = [
      jug("a1", [["arquero", 5]]),
      jug("a2", [["arquero", 5]]),
      ...Array.from({ length: 4 }, (_, i) => jug(`d${String(i)}`, [["defensa", 6]])),
      ...Array.from({ length: 4 }, (_, i) => jug(`m${String(i)}`, [["mediocampista", 6]])),
    ];
    expect(() => generarAlineacion(js, { rnd: seeded(1) })).toThrow(AlineacionError);
  });

  it("lanza error si no hay formación posible (todos arqueros)", () => {
    const js = Array.from({ length: 10 }, (_, i) => jug(`a${String(i)}`, [["arquero", 5]]));
    expect(() => generarAlineacion(js, { rnd: seeded(1) })).toThrow(AlineacionError);
  });

  it("'Nueva alineación' devuelve una firma distinta cuando hay alternativas", () => {
    // Plantel simétrico: todos valen 5, hay muchos óptimos con diferencia 0.
    const pos: Posicion[] = ["arquero", "defensa", "mediocampista", "delantero", "defensa", "mediocampista", "delantero"];
    const js = Array.from({ length: 14 }, (_, i) => jug(`s${String(i)}`, [[pos[i % 7]!, 5]]));
    const primera = generarAlineacion(js, { rnd: seeded(2) });
    const segunda = generarAlineacion(js, { rnd: seeded(4), previa: primera.firma });
    expect(segunda.firma).not.toBe(primera.firma);
    // Y la nueva también es óptima: misma diferencia y suma total.
    expect(Math.abs(segunda.lados[0].suma - segunda.lados[1].suma)).toBe(Math.abs(primera.lados[0].suma - primera.lados[1].suma));
    expect(segunda.lados[0].suma + segunda.lados[1].suma).toBe(primera.lados[0].suma + primera.lados[1].suma);
  });

  it("es determinista con la misma semilla aleatoria", () => {
    const js = plantel(12, 5);
    expect(generarAlineacion(js, { rnd: seeded(42) }).firma).toBe(generarAlineacion(js, { rnd: seeded(42) }).firma);
  });
});

/** Mínima diferencia de sumas entre dos grupos de tamaño ±1 (fuerza bruta, n pequeño). */
function minimaDiferencia(valores: number[]): number {
  const n = valores.length;
  const total = valores.reduce((a, b) => a + b, 0);
  let mejor = Infinity;
  for (let mask = 0; mask < 1 << n; mask++) {
    let cnt = 0;
    let s = 0;
    for (let i = 0; i < n; i++) if (mask & (1 << i)) { cnt++; s += valores[i]!; }
    if (Math.abs(cnt - (n - cnt)) > 1) continue;
    mejor = Math.min(mejor, Math.abs(total - 2 * s));
  }
  return mejor;
}
