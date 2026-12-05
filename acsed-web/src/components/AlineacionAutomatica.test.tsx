import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AlineacionAutomatica } from "./AlineacionAutomatica";
import type { Convocatoria, Jugador, Posicion } from "../api/types";

const nombresEq: Record<string, string> = { e1: "Alfa", e2: "Beta" };
const POS: Posicion[] = ["arquero", "defensa", "mediocampista", "delantero", "defensa", "mediocampista", "delantero"];

/** n jugadores con formación factible (patrón 1 ARQ / 2 DEF / 2 MC / 2 DEL cada 7 (supera el mínimo de 1 DEL)). */
function jugadores(n: number): Jugador[] {
  return Array.from({ length: n }, (_, i) => ({
    id: `j${String(i)}`,
    nombre: `Jug${String(i)}`,
    posiciones: [{ posicion: POS[i % 7]!, evaluacion: 1 + (i % 9) }],
  }));
}

function convocados(js: Jugador[]): Convocatoria[] {
  return js.map((j, i) => ({
    id: `c${String(i)}`, partidoId: "p", jugadorId: j.id, equipoId: i % 2 ? "e2" : "e1",
    estado: "convocado", createdBy: null, createdAt: null,
  }));
}

function mockFetch(respuestaPut: () => Response = () => new Response(JSON.stringify([]), { status: 200 })) {
  const fn = vi.fn(async (_url: string | URL, init?: RequestInit): Promise<Response> => {
    if (init?.method === "PUT") return respuestaPut();
    return new Response("[]", { status: 200 });
  });
  vi.stubGlobal("fetch", fn);
  return fn;
}

function renderAlin(opts: { conv?: Convocatoria[]; js?: Jugador[]; onCambio?: () => void } = {}) {
  const js = opts.js ?? jugadores(12);
  const onCambio = opts.onCambio ?? vi.fn();
  render(
    <AlineacionAutomatica
      partidoId="p"
      localId="e1"
      visitaId="e2"
      convocatorias={opts.conv ?? []}
      jugadores={js}
      nombreEquipo={(id) => nombresEq[id] ?? id}
      onCambio={onCambio}
    />,
  );
  return { onCambio };
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("AlineacionAutomatica sin convocatorias (selección)", () => {
  it("abre la selección, excluye sin posiciones con aviso y deshabilita Continuar con menos de 10", async () => {
    const user = userEvent.setup();
    mockFetch();
    const js = [...jugadores(10), { id: "x", nombre: "SinPos", posiciones: [] }];
    renderAlin({ js });

    await user.click(screen.getByText("Alinear automáticamente"));
    expect(screen.getByText("Seleccionar jugadores")).toBeInTheDocument();
    expect(screen.getByText("1 jugador sin posiciones no puede ser alineado.")).toBeInTheDocument();
    expect(screen.queryByText("SinPos")).not.toBeInTheDocument();

    const continuar = screen.getByRole("button", { name: "Continuar (0)" });
    expect(continuar).toBeDisabled();
    for (let i = 0; i < 9; i++) await user.click(screen.getByText(`Jug${String(i)}`));
    expect(screen.getByRole("button", { name: "Continuar (9)" })).toBeDisabled();
    await user.click(screen.getByText("Jug9"));
    expect(screen.getByRole("button", { name: "Continuar (10)" })).toBeEnabled();
  });

  it("con los jugadores elegidos muestra la sugerencia con líneas, badges y sumatorias", async () => {
    const user = userEvent.setup();
    mockFetch();
    renderAlin({ js: jugadores(12) });

    await user.click(screen.getByText("Alinear automáticamente"));
    for (let i = 0; i < 12; i++) await user.click(screen.getByText(`Jug${String(i)}`));
    await user.click(screen.getByRole("button", { name: "Continuar (12)" }));

    expect(screen.getByText("Alineación sugerida")).toBeInTheDocument();
    // Encabezado de cada equipo con su sumatoria de puntos.
    expect(screen.getByText(/^Alfa: \d+ pts$/)).toBeInTheDocument();
    expect(screen.getByText(/^Beta: \d+ pts$/)).toBeInTheDocument();
    // Badge único con formato "Nombre · ABREV evaluación"
    expect(screen.getAllByText(/^Jug\d+ · (ARQ|DEF|MC|DEL) \d+$/)).toHaveLength(12);
    expect(screen.getByRole("button", { name: "Nueva alineación" })).toBeEnabled();
    expect(screen.getByRole("button", { name: "Guardar" })).toBeEnabled();
  });
});

describe("AlineacionAutomatica con convocatorias", () => {
  it("genera directo la sugerencia con los convocados, sin abrir selección", async () => {
    const user = userEvent.setup();
    mockFetch();
    const js = jugadores(12);
    renderAlin({ conv: convocados(js), js });

    await user.click(screen.getByText("Alinear automáticamente"));
    expect(screen.getByText("Alineación sugerida")).toBeInTheDocument();
    expect(screen.queryByText("Seleccionar jugadores")).not.toBeInTheDocument();
  });

  it("con menos de 10 convocados alineables muestra el error y no abre la sugerencia", async () => {
    const user = userEvent.setup();
    mockFetch();
    const js = jugadores(8);
    renderAlin({ conv: convocados(js), js });

    await user.click(screen.getByText("Alinear automáticamente"));
    expect(screen.getByText(/Se necesitan al menos 10 jugadores/)).toBeInTheDocument();
    expect(screen.queryByText("Alineación sugerida")).not.toBeInTheDocument();
  });
});

describe("AlineacionAutomatica acciones", () => {
  it("'Nueva alineación' no llama al backend y mantiene la sheet abierta", async () => {
    const user = userEvent.setup();
    const fetchMock = mockFetch();
    renderAlin({ conv: convocados(jugadores(12)) });

    await user.click(screen.getByText("Alinear automáticamente"));
    await user.click(screen.getByRole("button", { name: "Nueva alineación" }));
    expect(screen.getByText("Alineación sugerida")).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("'Guardar' hace un único PUT con la alineación, cierra y actualiza", async () => {
    const user = userEvent.setup();
    const fetchMock = mockFetch();
    const { onCambio } = renderAlin({ conv: convocados(jugadores(12)) });

    await user.click(screen.getByText("Alinear automáticamente"));
    await user.click(screen.getByRole("button", { name: "Guardar" }));

    await waitFor(() => { expect(onCambio).toHaveBeenCalledTimes(1); });
    const puts = fetchMock.mock.calls.filter(([, init]) => init?.method === "PUT");
    expect(puts).toHaveLength(1);
    const body = JSON.parse(String(puts[0]![1]!.body)) as { convocatorias: Array<{ jugadorId: string; equipoId: string }> };
    expect(body.convocatorias).toHaveLength(12);
    expect(new Set(body.convocatorias.map((c) => c.jugadorId)).size).toBe(12);
    expect(body.convocatorias.every((c) => c.equipoId === "e1" || c.equipoId === "e2")).toBe(true);
    expect(screen.queryByText("Alineación sugerida")).not.toBeInTheDocument();
  });

  it("si 'Guardar' falla, muestra el error y mantiene la sugerencia", async () => {
    const user = userEvent.setup();
    mockFetch(() => new Response(JSON.stringify({ code: "ERR", message: "Fallo al guardar" }), { status: 500 }));
    const { onCambio } = renderAlin({ conv: convocados(jugadores(12)) });

    await user.click(screen.getByText("Alinear automáticamente"));
    await user.click(screen.getByRole("button", { name: "Guardar" }));

    expect(await screen.findByText("Fallo al guardar")).toBeInTheDocument();
    expect(screen.getByText("Alineación sugerida")).toBeInTheDocument();
    expect(onCambio).not.toHaveBeenCalled();
  });

  it("la X cierra la sheet descartando la sugerencia sin llamar al backend", async () => {
    const user = userEvent.setup();
    const fetchMock = mockFetch();
    const { onCambio } = renderAlin({ conv: convocados(jugadores(12)) });

    await user.click(screen.getByText("Alinear automáticamente"));
    const dialogo = screen.getByRole("dialog");
    await user.click(within(dialogo).getByRole("button", { name: "Cerrar" }));

    expect(screen.queryByText("Alineación sugerida")).not.toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
    expect(onCambio).not.toHaveBeenCalled();
  });
});
