import type { Jugador, Posicion } from "../api/types";

/**
 * HU-ALN-01: generación de alineaciones equilibradas.
 *
 * Función pura, sin React ni red. Busca la alineación óptima exacta para el
 * conjunto de jugadores dado, con este orden de objetivos:
 *   1. Minimizar los arcos improvisados: si hay jugadores con arquero cargado,
 *      el cupo de arquero lo ocupa un arquero real; se improvisa solo cuando
 *      no alcanza para cubrir ambos arcos (o la formación lo impide).
 *   2. Maximizar la suma total de evaluaciones: un jugador solo juega fuera
 *      de su mejor posición si la formación (cobertura de líneas) lo exige
 *      para alcanzar ese máximo.
 *   3. Entre las de suma total máxima, minimizar lexicográficamente el
 *      vector de pérdidas individuales ordenado de mayor a menor (pérdida =
 *      mejor evaluación del jugador - evaluación asignada): nadie pierde
 *      más de lo estrictamente necesario y, ante igualdad, se minimiza la
 *      segunda peor pérdida, etc.
 *   4. Entre las anteriores, minimizar la diferencia entre las sumas de
 *      evaluación de ambos equipos.
 *
 * Restricciones:
 * - Al menos 10 jugadores alineables (con posiciones cargadas), 5 por equipo
 *   como mínimo y diferencia de tamaño máxima de 1.
 * - Cada jugador aparece una sola vez, en un solo equipo y en una sola
 *   posición de las que tiene cargadas, salvo el arquero improvisado.
 * - Exactamente 1 arquero por equipo; la formación depende del tamaño:
 *   5-6: al menos 1 defensa, 1 mediocampista y 1 delantero, además del arquero.
 *   7: solo las combinaciones 1-2-3-1, 1-2-2-2, 1-3-2-1, 1-3-1-2, 1-2-1-3.
 *   8 o más: al menos 2 defensas, 1 mediocampista y 1 delantero, además del arquero.
 * - Sin fallback por adyacencia: si la formación no puede cumplirse se lanza
 *   AlineacionError y no se genera ninguna alineación.
 * - Arquero improvisado: solo se improvisa si no queda ningún arquero real
 *   disponible para el cupo (ver objetivo 1). El improvisado es el peor
 *   evaluado de su equipo según su mejor posición. Su Badge muestra esa mejor
 *   posición y su evaluación, y no cuenta para los mínimos de su línea.
 *   En caso de empate en el peor valor, la elección es aleatoria (ver `rnd`).
 */

export const MIN_JUGADORES_POR_EQUIPO = 5;
export const MIN_JUGADORES_TOTAL = MIN_JUGADORES_POR_EQUIPO * 2;

/** Orden de líneas de arriba a abajo en la sugerencia. */
export const ORDEN_LINEAS: Posicion[] = ["arquero", "defensa", "mediocampista", "delantero"];

export interface OpcionPosicion {
  posicion: Posicion;
  evaluacion: number;
}

export interface Miembro {
  jugadorId: string;
  nombre: string;
  /** Posición real del jugador (una de las que tiene cargadas) y su evaluación en ella. */
  posicion: Posicion;
  evaluacion: number;
  /** Todas las posiciones cargadas del jugador (HU-POS-01). */
  opciones?: OpcionPosicion[];
}

export interface Ubicado extends Miembro {
  /** Línea en la que se muestra. En el arquero improvisado difiere de `posicion`. */
  linea: Posicion;
}

export interface LadoAlineacion {
  lineas: Record<Posicion, Ubicado[]>;
  suma: number;
}

export interface Alineacion {
  /** lados[0] = local, lados[1] = visita. */
  lados: [LadoAlineacion, LadoAlineacion];
  /** Firma para evitar repetir la sugerencia anterior. */
  firma: string;
}

export class AlineacionError extends Error {}

export interface OpcionesGeneracion {
  /** Firma de la sugerencia anterior: se intenta devolver una distinta. */
  previa?: string;
  /** Fuente de aleatoriedad (inyectable para tests). Sin ella se usa Math.random. */
  rnd?: () => number;
}

/** Índice de línea dentro de ORDEN_LINEAS. */
const INDICE_LINEA: Record<Posicion, number> = {
  arquero: 0,
  defensa: 1,
  mediocampista: 2,
  delantero: 3,
};

interface Plantilla {
  linea: Posicion;
  posicion: Posicion;
  evaluacion: number;
  improvisado: boolean;
}

interface Candidato {
  jugadorId: string;
  nombre: string;
  opciones: OpcionPosicion[];
  /** Plantillas de colocación por equipo (sin el candidato ni el equipo). */
  plantillas: [Plantilla[], Plantilla[]];
  /** Mejor evaluación entre todas sus posiciones. */
  mejorEvaluacion: number;
  /** Peor evaluación entre todas sus posiciones. */
  menorEvaluacion: number;
  /** Posición de la mejor evaluación (en empate, la primera en ORDEN_LINEAS). */
  mejorPosicion: Posicion;
}

interface Decision {
  candidato: Candidato;
  equipo: 0 | 1;
  /** Línea ocupada en la formación. */
  linea: Posicion;
  /** Posición real mostrada en el Badge. */
  posicion: Posicion;
  evaluacion: number;
  /** True si el jugador ocupa el cupo de arquero como improvisado. */
  improvisado: boolean;
}

/** Máximo de soluciones óptimas conservadas para elegir al azar entre ellas. */
const MAX_SOLUCIONES_OPTIMAS = 200;

function en<T>(arr: readonly T[], i: number): T {
  const v = arr[i];
  if (v === undefined) throw new AlineacionError("Índice fuera de rango");
  return v;
}

function mejorPosicionDe(opciones: OpcionPosicion[]): { posicion: Posicion; evaluacion: number } {
  let mejor = en(opciones, 0);
  for (const o of opciones) {
    if (o.evaluacion > mejor.evaluacion || (o.evaluacion === mejor.evaluacion && INDICE_LINEA[o.posicion] < INDICE_LINEA[mejor.posicion])) {
      mejor = o;
    }
  }
  return { posicion: mejor.posicion, evaluacion: mejor.evaluacion };
}

/**
 * Combinaciones (defensa, mediocampista, delantero) válidas para un equipo de
 * `tamano` jugadores, además del único arquero. Orden: defensa, mediocampista, delantero.
 */
export function formacionesPorTamano(tamano: number): Array<[number, number, number]> {
  if (tamano === 7) {
    return [
      [2, 3, 1],
      [2, 2, 2],
      [3, 2, 1],
      [3, 1, 2],
      [2, 1, 3],
    ];
  }
  const resto = tamano - 1;
  const minDefensa = tamano >= 8 ? 2 : 1;
  const out: Array<[number, number, number]> = [];
  for (let d = minDefensa; d <= resto - 2; d++) {
    for (let m = 1; m <= resto - d - 1; m++) {
      const f = resto - d - m;
      if (f >= 1) out.push([d, m, f]);
    }
  }
  return out;
}

/** Plantillas de colocación de un jugador (reales + arquero improvisado). */
function plantillasDe(c: Pick<Candidato, "opciones" | "mejorPosicion" | "mejorEvaluacion">): Plantilla[] {
  const out: Plantilla[] = c.opciones.map((o) => ({ linea: o.posicion, posicion: o.posicion, evaluacion: o.evaluacion, improvisado: false }));
  // Arquero improvisado: disponible para todo jugador de campo (su mejor
  // posición no es arquero). Aporta su mejor evaluación y se muestra con ella.
  if (c.mejorPosicion !== "arquero") {
    out.push({ linea: "arquero", posicion: c.mejorPosicion, evaluacion: c.mejorEvaluacion, improvisado: true });
  }
  return out;
}

function firmaDe(decisiones: Decision[]): string {
  return decisiones
    .map((d) => `${d.candidato.jugadorId}:${String(d.equipo)}:${d.linea}:${d.posicion}:${String(d.evaluacion)}`)
    .sort()
    .join("|");
}

/** Métricas que ordenan una alineación según los objetivos de la HU. */
interface MetricasSolucion {
  imp: number;
  total: number;
  /** Pérdidas individuales (mejor - asignada) ordenadas de mayor a menor. */
  perdidas: number[];
  dif: number;
}

/** Compara dos vectores de pérdidas ordenados de mayor a menor, lexicográficamente. */
function compararPerdidas(a: readonly number[], b: readonly number[]): number {
  const n = Math.max(a.length, b.length);
  for (let i = 0; i < n; i++) {
    const d = (a[i] ?? 0) - (b[i] ?? 0);
    if (d !== 0) return d;
  }
  return 0;
}

/**
 * Compara dos soluciones: primero arcos improvisados (menor mejor), luego
 * suma total (mayor mejor), luego pérdidas individuales en orden
 * lexicográfico (menor mejor) y por último la diferencia (menor mejor).
 * Devuelve < 0 si `a` es mejor, > 0 si `b` es mejor y 0 si empatan.
 */
function compararSoluciones(a: MetricasSolucion, b: MetricasSolucion): number {
  if (a.imp !== b.imp) return a.imp - b.imp;
  if (a.total !== b.total) return b.total - a.total;
  const perdidas = compararPerdidas(a.perdidas, b.perdidas);
  if (perdidas !== 0) return perdidas;
  return a.dif - b.dif;
}

function mismasMetricas(a: MetricasSolucion, b: MetricasSolucion): boolean {
  return compararSoluciones(a, b) === 0;
}

interface ContextoBusqueda {
  candidatos: Candidato[];
  /** Sufijo i: suma de mejores evaluaciones de los candidatos[i..]. */
  sufijoMejor: number[];
  /** Sufijo i: suma de peores evaluaciones de los candidatos[i..]. */
  sufijoPeor: number[];
  /** Prefijos de las mínimas evaluaciones restantes ordenadas de menor a mayor. */
  prefijoMinimos: number[][];
  /** Prefijos de las mejores evaluaciones restantes ordenadas de mayor a menor. */
  prefijoMaximos: number[][];
  tamano: [number, number];
  clavesFormacion: [Set<string>, Set<string>];
  /** Máximo por línea (índice de ORDEN_LINEAS) permitido en cada equipo. */
  topeLinea: [number[], number[]];
  /** Sufijo i, máscara: jugadores restantes elegibles para alguna línea de campo de la máscara. */
  sufijoElegibles: number[][];
}

/** Hall sobre las 3 líneas de campo: la demanda pendiente no puede superar a los jugadores elegibles restantes. */
function hallViable(ctx: ContextoBusqueda, desde: number, conteo: [number[], number[]], equipo: 0 | 1, minimo: [number, number, number]): boolean {
  // Líneas de campo: defensa (1), mediocampista (2), delantero (3) en ORDEN_LINEAS.
  for (let mask = 1; mask < 8; mask++) {
    let demanda = 0;
    for (let li = 1; li <= 3; li++) {
      if (!(mask & (1 << (li - 1)))) continue;
      demanda += Math.max(0, en(minimo, li - 1) - (conteo[equipo][li] ?? 0));
    }
    if (demanda > (en(ctx.sufijoElegibles, desde)[mask] ?? 0)) return false;
  }
  return true;
}

function buscarOptimos(ctx: ContextoBusqueda): { metricas: MetricasSolucion; soluciones: Decision[][] } {
  const { candidatos } = ctx;
  // Centinela: cualquier solución válida es mejor que él (imp = Infinity).
  let mejor: MetricasSolucion = { imp: Infinity, total: -Infinity, perdidas: [], dif: Infinity };
  const soluciones: Decision[][] = [];
  const decisiones: Decision[] = [];
  const conteo: [number[], number[]] = [
    [0, 0, 0, 0],
    [0, 0, 0, 0],
  ];
  const sumas: [number, number] = [0, 0];
  // Arquero improvisado designado por equipo (para la regla del peor evaluado).
  const improvisadoDe: [Decision | null, Decision | null] = [null, null];
  // Cantidad de arcos improvisados llevados (objetivo 1: minimizarla).
  let improvisados = 0;

  function perdidasDe(decisionesParciales: Decision[], rellenarCeros = false): number[] {
    const perdidas = decisionesParciales.map((d) => d.candidato.mejorEvaluacion - d.evaluacion);
    if (rellenarCeros) {
      // Pérdida optimista (0) para los jugadores aún sin asignar.
      while (perdidas.length < candidatos.length) perdidas.push(0);
    }
    return perdidas.sort((a, b) => b - a);
  }

  function registrarSolucion(): void {
    const metricas: MetricasSolucion = {
      imp: improvisados,
      total: sumas[0] + sumas[1],
      perdidas: perdidasDe(decisiones),
      dif: Math.abs(sumas[0] - sumas[1]),
    };
    if (compararSoluciones(metricas, mejor) < 0) {
      mejor = metricas;
      soluciones.length = 0;
      soluciones.push([...decisiones]);
    } else if (mismasMetricas(metricas, mejor) && soluciones.length < MAX_SOLUCIONES_OPTIMAS) {
      soluciones.push([...decisiones]);
    }
  }

  function puedePodar(indice: number): boolean {
    if (mejor.imp === Infinity) return false;
    // El conteo de improvisados ya asignados nunca puede bajar: si supera el
    // objetivo, esta rama no puede mejorar. Si está por debajo, puede ganar
    // por objetivo 1, así que no se poda.
    if (improvisados > mejor.imp) return true;
    if (improvisados < mejor.imp) return false;
    const totalActual = sumas[0] + sumas[1];
    const totalMaximo = totalActual + (ctx.sufijoMejor[indice] ?? 0);
    // La suma total es el objetivo 2: si ni siquiera empatando el máximo
    // alcanzable se llega al mejor total, esta rama no puede ganar ni empatar.
    if (totalMaximo < mejor.total) return true;
    // Si el máximo alcanzable supera el mejor total, la rama puede mejorar prima.
    if (totalMaximo > mejor.total) return false;
    // Solo puede empatar en el total: se poda si tampoco puede ganar en el
    // objetivo 3 (pérdidas individuales, con cota optimista de 0 para los
    // jugadores aún sin asignar) ni, empatando también allí, en el 4.
    if (compararPerdidas(perdidasDe(decisiones, true), mejor.perdidas) > 0) return true;
    if (compararPerdidas(perdidasDe(decisiones, true), mejor.perdidas) !== 0) return false;
    const totalMinimo = totalActual + (ctx.sufijoPeor[indice] ?? 0);
    // Rango de la suma final del equipo 0 según los cupos que le quedan.
    const asignados0 = (conteo[0][0] ?? 0) + (conteo[0][1] ?? 0) + (conteo[0][2] ?? 0) + (conteo[0][3] ?? 0);
    const cupos0 = Math.max(0, ctx.tamano[0] - asignados0);
    const minimos = en(ctx.prefijoMinimos, indice);
    const maximos = en(ctx.prefijoMaximos, indice);
    const suma0Minima = sumas[0] + (minimos[cupos0] ?? 0);
    const suma0Maxima = sumas[0] + (maximos[cupos0] ?? 0);
    // X = 2*suma0 - total; la diferencia final es |X|. Intervalo optimista de X.
    const xMinimo = 2 * suma0Minima - totalMaximo;
    const xMaximo = 2 * suma0Maxima - totalMinimo;
    const difMinimaPosible = xMinimo > 0 ? xMinimo : xMaximo < 0 ? -xMaximo : 0;
    if (difMinimaPosible > mejor.dif) return true;
    // Ya hay suficientes soluciones óptimas guardadas y este nodo solo puede empatar.
    if (soluciones.length >= MAX_SOLUCIONES_OPTIMAS && difMinimaPosible >= mejor.dif) return true;
    return false;
  }

  function dfs(indice: number): void {
    if (puedePodar(indice)) return;
    if (indice >= candidatos.length) {
      // Verificar formación exacta de cada equipo.
      for (const equipo of [0, 1] as const) {
        const clave = `${String(conteo[equipo][1] ?? 0)}-${String(conteo[equipo][2] ?? 0)}-${String(conteo[equipo][3] ?? 0)}`;
        if (conteo[equipo][0] !== 1 || !en(ctx.clavesFormacion, equipo).has(clave)) return;
      }
      registrarSolucion();
      return;
    }

    const c = en(candidatos, indice);
    const opciones: Decision[] = [];
    // El primer jugador fija el equipo 0 para romper la simetría entre equipos.
    const equipos: Array<0 | 1> = indice === 0 ? [0] : [0, 1];
    for (const equipo of equipos) {
      for (const plantilla of en(c.plantillas, equipo)) {
        const d: Decision = { candidato: c, equipo, ...plantilla };
        const li = INDICE_LINEA[d.linea];
        if ((conteo[equipo][li] ?? 0) >= (en(ctx.topeLinea, equipo)[li] ?? Infinity)) continue;
        if (d.improvisado) {
          // La regla del peor evaluado: ningún miembro del equipo puede tener
          // mejor evaluación menor que el improvisado (el empate sí vale).
          if (improvisadoDe[equipo] !== null) continue;
          const peorQue = decisiones.some(
            (x) => x.equipo === equipo && x.candidato.mejorEvaluacion < c.mejorEvaluacion,
          );
          if (peorQue) continue;
        } else {
          // Si ya hay improvisado en el equipo, este jugador no puede ser peor que él.
          const imp = improvisadoDe[equipo];
          if (imp !== null && c.mejorEvaluacion < imp.candidato.mejorEvaluacion) continue;
        }
        opciones.push(d);
      }
    }
    // Primero las opciones que más aportan (objetivo 2) y, ante igualdad,
    // las que más equilibran (objetivo 4): así se encuentran pronto las
    // soluciones buenas y la poda por suma total resulta efectiva.
    opciones.sort((a, b) => {
      if (b.evaluacion !== a.evaluacion) return b.evaluacion - a.evaluacion;
      const difA = Math.abs(sumas[0] + (a.equipo === 0 ? a.evaluacion : 0) - (sumas[1] + (a.equipo === 1 ? a.evaluacion : 0)));
      const difB = Math.abs(sumas[0] + (b.equipo === 0 ? b.evaluacion : 0) - (sumas[1] + (b.equipo === 1 ? b.evaluacion : 0)));
      return difA - difB;
    });

    for (const d of opciones) {
      const equipo = d.equipo;
      const li = INDICE_LINEA[d.linea];
      conteo[equipo][li] = (conteo[equipo][li] ?? 0) + 1;
      sumas[equipo] += d.evaluacion;
      decisiones.push(d);
      if (d.improvisado) {
        improvisadoDe[equipo] = d;
        improvisados += 1;
      }
      // Hall por equipo solo si el equipo puede llegar a su mínimo de campo.
      const minimo = equipo === 0 ? (ctx.tamano[0] === 7 ? [2, 1, 1] : ctx.tamano[0] >= 8 ? [2, 1, 1] : [1, 1, 1]) : (ctx.tamano[1] === 7 ? [2, 1, 1] : ctx.tamano[1] >= 8 ? [2, 1, 1] : [1, 1, 1]);
      if (hallViable(ctx, indice + 1, conteo, equipo, minimo as [number, number, number])) {
        dfs(indice + 1);
      }
      if (d.improvisado) {
        improvisadoDe[equipo] = null;
        improvisados -= 1;
      }
      decisiones.pop();
      sumas[equipo] -= d.evaluacion;
      conteo[equipo][li] = (conteo[equipo][li] ?? 0) - 1;
    }
  }

  dfs(0);
  return { metricas: mejor, soluciones };
}

function topePorLinea(tamano: number): number[] {
  const formaciones = formacionesPorTamano(tamano);
  const tope = [1, 0, 0, 0];
  for (const [d, m, f] of formaciones) {
    tope[1] = Math.max(tope[1] ?? 0, d);
    tope[2] = Math.max(tope[2] ?? 0, m);
    tope[3] = Math.max(tope[3] ?? 0, f);
  }
  return tope;
}

function construirLado(decisiones: Decision[], equipo: 0 | 1): LadoAlineacion {
  const lineas: Record<Posicion, Ubicado[]> = { arquero: [], defensa: [], mediocampista: [], delantero: [] };
  let suma = 0;
  for (const d of decisiones) {
    if (d.equipo !== equipo) continue;
    lineas[d.linea].push({
      jugadorId: d.candidato.jugadorId,
      nombre: d.candidato.nombre,
      posicion: d.posicion,
      evaluacion: d.evaluacion,
      opciones: d.candidato.opciones,
      linea: d.linea,
    });
    suma += d.evaluacion;
  }
  for (const linea of ORDEN_LINEAS) {
    lineas[linea].sort((a, b) => b.evaluacion - a.evaluacion || a.nombre.localeCompare(b.nombre));
  }
  return { lineas, suma };
}

/**
 * Genera una alineación equilibrada para los jugadores dados (solo los que
 * tienen posiciones). Lanza AlineacionError si hay menos de 10 o si no se
 * puede cumplir la formación de ambos equipos.
 */
export function generarAlineacion(jugadores: Jugador[], opts: OpcionesGeneracion = {}): Alineacion {
  const rnd = opts.rnd ?? Math.random;
  const candidatos: Candidato[] = jugadores
    .filter((j) => j.posiciones.length > 0)
    .map((j) => {
      const opciones = j.posiciones.map((p) => ({ posicion: p.posicion, evaluacion: p.evaluacion }));
      const mejor = mejorPosicionDe(opciones);
      const plantillas = plantillasDe({ opciones, mejorPosicion: mejor.posicion, mejorEvaluacion: mejor.evaluacion });
      return {
        plantillas: [plantillas, plantillas],
        jugadorId: j.id,
        nombre: j.nombre,
        opciones,
        mejorEvaluacion: mejor.evaluacion,
        menorEvaluacion: Math.min(...opciones.map((o) => o.evaluacion)),
        mejorPosicion: mejor.posicion,
      };
    });
  if (candidatos.length < MIN_JUGADORES_TOTAL) {
    throw new AlineacionError(`Se necesitan al menos ${String(MIN_JUGADORES_TOTAL)} jugadores para alinear (hay ${String(candidatos.length)}).`);
  }
  // Los jugadores con menos opciones primero: podan antes las líneas.
  candidatos.sort((a, b) => a.opciones.length - b.opciones.length || b.mejorEvaluacion - a.mejorEvaluacion || a.nombre.localeCompare(b.nombre));

  const n = candidatos.length;
  const sufijoMejor = new Array<number>(n + 1).fill(0);
  const sufijoPeor = new Array<number>(n + 1).fill(0);
  const prefijoMinimos: number[][] = [];
  const prefijoMaximos: number[][] = [];
  for (let i = n - 1; i >= 0; i--) {
    sufijoMejor[i] = (sufijoMejor[i + 1] ?? 0) + (candidatos[i]?.mejorEvaluacion ?? 0);
    sufijoPeor[i] = (sufijoPeor[i + 1] ?? 0) + (candidatos[i]?.menorEvaluacion ?? 0);
    const mins = candidatos.slice(i).map((c) => c.menorEvaluacion).sort((a, b) => a - b);
    const maxs = candidatos.slice(i).map((c) => c.mejorEvaluacion).sort((a, b) => b - a);
    prefijoMinimos.unshift([0, ...mins.map((_, k) => mins.slice(0, k + 1).reduce((s, v) => s + v, 0))]);
    prefijoMaximos.unshift([0, ...maxs.map((_, k) => maxs.slice(0, k + 1).reduce((s, v) => s + v, 0))]);
  }
  prefijoMinimos.push([0]);
  prefijoMaximos.push([0]);
  const sufijoElegibles: number[][] = [];
  for (let i = 0; i <= n; i++) {
    const fila = new Array<number>(8).fill(0);
    for (let mask = 1; mask < 8; mask++) {
      let cuenta = 0;
      for (let k = i; k < n; k++) {
        const c = en(candidatos, k);
        const elegible = [1, 2, 3].some((li) => (mask & (1 << (li - 1))) !== 0 && c.opciones.some((o) => o.posicion === ORDEN_LINEAS[li]));
        if (elegible) cuenta++;
      }
      fila[mask] = cuenta;
    }
    sufijoElegibles.push(fila);
  }

  // Tamaños posibles de cada equipo: difieren en a lo sumo 1.
  const tamanosPosibles: Array<[number, number]> = n % 2 === 0 ? [[n / 2, n / 2]] : [[Math.floor(n / 2), Math.ceil(n / 2)], [Math.ceil(n / 2), Math.floor(n / 2)]];

  let mejorGlobal: MetricasSolucion | null = null;
  let solucionesOptimas: Decision[][] = [];
  for (const tamano of tamanosPosibles) {
    const claves: [Set<string>, Set<string>] = [
      new Set(formacionesPorTamano(tamano[0]).map(([d, m, f]) => `${String(d)}-${String(m)}-${String(f)}`)),
      new Set(formacionesPorTamano(tamano[1]).map(([d, m, f]) => `${String(d)}-${String(m)}-${String(f)}`)),
    ];
    const ctx: ContextoBusqueda = {
      candidatos,
      sufijoMejor,
      tamano,
      sufijoPeor,
      prefijoMinimos,
      prefijoMaximos,
      sufijoElegibles,
      clavesFormacion: claves,
      topeLinea: [topePorLinea(tamano[0]), topePorLinea(tamano[1])],
    };
    const resultado = buscarOptimos(ctx);
    if (resultado.soluciones.length === 0) continue;
    if (mejorGlobal === null || compararSoluciones(resultado.metricas, mejorGlobal) < 0) {
      mejorGlobal = resultado.metricas;
      solucionesOptimas = resultado.soluciones;
    } else if (mismasMetricas(resultado.metricas, mejorGlobal)) {
      for (const s of resultado.soluciones) {
        if (solucionesOptimas.length < MAX_SOLUCIONES_OPTIMAS) solucionesOptimas.push(s);
      }
    }
  }

  if (mejorGlobal === null || solucionesOptimas.length === 0) {
    throw new AlineacionError("No es posible generar una alineación válida con estos jugadores.");
  }

  // Elegir al azar entre las soluciones óptimas; si se pasó la firma previa,
  // preferir una distinta (caso borde: si solo existe la previa, se mantiene).
  const distintas = solucionesOptimas.filter((s) => firmaDe(s) !== opts.previa);
  const pool = distintas.length > 0 ? distintas : solucionesOptimas;
  const elegida = en(pool, Math.floor(rnd() * pool.length));
  return {
    lados: [construirLado(elegida, 0), construirLado(elegida, 1)],
    firma: firmaDe(elegida),
  };
}
