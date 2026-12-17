import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { CargaVivo } from "./CargaVivo";
import type { Convocatoria, Evento } from "../api/types";

const conv: Convocatoria[] = [
  { id: "c1", partidoId: "p", jugadorId: "j1", equipoId: "e1", estado: "convocado", createdBy: null, createdAt: null },
];

function mockDetalle() {
  return vi.fn(async (url: string | URL, init?: RequestInit): Promise<Response> => {
    const u = String(url);
    if (init?.method === "POST" && u.endsWith("/eventos")) {
      return new Response(JSON.stringify({ id: "ev9", tipo: "gol" }), { status: 201 });
    }
    if (init?.method === "DELETE") return new Response(null, { status: 204 });
    return new Response("[]", { status: 200 });
  });
}

describe("CargaVivo flujo crítico 2 taps", () => {
  it("tap jugador + tap GOL registra POST y Deshacer borra", async () => {
    const user = userEvent.setup();
    const fetchMock = mockDetalle();
    vi.stubGlobal("fetch", fetchMock);
    const onCambio = vi.fn();

    render(
      <CargaVivo
        partidoId="p"
        estadoPartido="en_juego"
        localId="e1"
        visitaId="e2"
        minutoAuto={null}
        inicioEn={null}
        finEn={null}
        minutoFin={null}

        mvpJugadorId={null}
        convocatorias={conv}
        eventos={[]}
        nombreJugador={() => "Juan"}
        nombreEquipo={() => "Los Pibes"}
        onCambio={onCambio}
      />,
    );

    await user.click(screen.getByText("Juan"));
    await user.click(screen.getByText("GOL"));

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        expect.stringContaining("/partidos/p/eventos"),
        expect.objectContaining({ method: "POST" }),
      );
    });
    const [, init] = fetchMock.mock.calls.find(([, i]) => (i as RequestInit).method === "POST") as unknown as [string, RequestInit];
    expect(JSON.parse(init.body as string) as unknown).toMatchObject({ jugadorId: "j1", equipoId: "e1", tipo: "gol" });

    await user.click(screen.getByText("Deshacer"));
    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        expect.stringContaining("/eventos/ev9"),
        expect.objectContaining({ method: "DELETE" }),
      );
    });
    expect(onCambio).toHaveBeenCalled();
    vi.unstubAllGlobals();
  });

  it("tap T. AMARILLA registra tarjeta con toast propio", async () => {
    const user = userEvent.setup();
    const fetchMock = mockDetalle();
    vi.stubGlobal("fetch", fetchMock);
    const onCambio = vi.fn();

    render(
      <CargaVivo
        partidoId="p"
        estadoPartido="en_juego"
        localId="e1"
        visitaId="e2"
        minutoAuto={null}
        inicioEn={null}
        finEn={null}
        minutoFin={null}

        mvpJugadorId={null}
        convocatorias={conv}
        eventos={[]}
        nombreJugador={() => "Juan"}
        nombreEquipo={() => "Los Pibes"}
        onCambio={onCambio}
      />,
    );

    await user.click(screen.getByText("Juan"));
    expect(screen.getByText("GOL").closest("div.flex.gap-2")).not.toBeNull();
    await user.click(screen.getByText("T. AMARILLA"));

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        expect.stringContaining("/partidos/p/eventos"),
        expect.objectContaining({ method: "POST" }),
      );
    });
    const [, init] = fetchMock.mock.calls.find(([, i]) => (i as RequestInit).method === "POST") as unknown as [string, RequestInit];
    expect(JSON.parse(init.body as string) as unknown).toMatchObject({ jugadorId: "j1", equipoId: "e1", tipo: "amarilla" });
    expect(await screen.findByText("Tarjeta registrada")).toBeInTheDocument();
    expect(onCambio).toHaveBeenCalled();
    vi.unstubAllGlobals();
  });

  it("cronología muestra pelota en gol y tarjeta con etiqueta accesible", async () => {
    const user = userEvent.setup();
    vi.stubGlobal("fetch", mockDetalle());
    const convocadosLocal: Convocatoria[] = [
      { id: "c1", partidoId: "p", jugadorId: "j1", equipoId: "e1", estado: "convocado", createdBy: null, createdAt: null },
      { id: "c2", partidoId: "p", jugadorId: "j2", equipoId: "e1", estado: "convocado", createdBy: null, createdAt: null },
    ];
    const ev = (id: string, jugadorId: string, tipo: Evento["tipo"], minuto: number | null): Evento => ({
      id, partidoId: "p", jugadorId, equipoId: "e1", tipo, minuto, createdBy: null, createdAt: null,
    });
    render(
      <CargaVivo
        partidoId="p"
        estadoPartido="en_juego"
        localId="e1"
        visitaId="e2"
        minutoAuto={null}
        inicioEn={null}
        finEn={null}
        minutoFin={null}

        mvpJugadorId={null}
        convocatorias={convocadosLocal}
        eventos={[ev("ev1", "j1", "gol", 23), ev("ev2", "j2", "amarilla", 45)]}
        nombreJugador={(id) => ({ j1: "Juan", j2: "Pedro" })[id] ?? id}
        nombreEquipo={() => "Los Pibes"}
        onCambio={vi.fn()}
      />,
    );

    await user.click(screen.getByRole("button", { name: /Cronología \(2\)/ }));
    expect(screen.getByLabelText("Gol de Juan")).toBeInTheDocument();
    expect(screen.getByLabelText("Tarjeta amarilla de Pedro")).toBeInTheDocument();
    expect(screen.getByLabelText("Gol de Juan").querySelector("svg")).not.toBeNull();
    expect(screen.getByLabelText("Tarjeta amarilla de Pedro").querySelector("svg")).not.toBeNull();
    vi.unstubAllGlobals();
  });
});

describe("CargaVivo compacta", () => {
  const convocados: Convocatoria[] = [
    { id: "c1", partidoId: "p", jugadorId: "j1", equipoId: "e1", estado: "convocado", createdBy: null, createdAt: null },
    { id: "c2", partidoId: "p", jugadorId: "j2", equipoId: "e1", estado: "convocado", createdBy: null, createdAt: null },
    { id: "c3", partidoId: "p", jugadorId: "j3", equipoId: "e1", estado: "convocado", createdBy: null, createdAt: null },
  ];
  const nombres: Record<string, string> = { j1: "Juan", j2: "Pedro", j3: "Luis", e1: "Los Pibes" };
  const evento = (id: string, jugadorId: string, tipo: Evento["tipo"], minuto: number | null = null): Evento => ({
    id,
    partidoId: "p",
    jugadorId,
    equipoId: "e1",
    tipo,
    minuto,
    createdBy: null,
    createdAt: null,
  });

  it("muestra solo conteos mayores que cero con espacio", () => {
    vi.stubGlobal("fetch", mockDetalle());
    render(
      <CargaVivo
        partidoId="p"
        estadoPartido="en_juego"
        localId="e1"
        visitaId="e2"
        minutoAuto={null}
        inicioEn={null}
        finEn={null}
        minutoFin={null}

        mvpJugadorId={null}
        convocatorias={convocados}
        eventos={[evento("ev1", "j1", "gol"), evento("ev2", "j1", "gol"), evento("ev3", "j1", "penal"), evento("ev4", "j2", "autogol")]}
        nombreJugador={(id) => nombres[id] ?? id}
        nombreEquipo={() => "Los Pibes"}
        onCambio={vi.fn()}
      />,
    );

    expect(screen.getByText("G 2 · P 1")).toBeInTheDocument();
    expect(screen.getByText("AG 1")).toBeInTheDocument();
    expect(screen.queryByText("G 0")).not.toBeInTheDocument();
    expect(screen.queryByText("P 0")).not.toBeInTheDocument();
    vi.unstubAllGlobals();
  });

  it("quitar abre solo los eventos del jugador y borra sin tocar otros", async () => {
    const user = userEvent.setup();
    const fetchMock = mockDetalle();
    vi.stubGlobal("fetch", fetchMock);
    const onCambio = vi.fn();
    const { rerender } = render(
      <CargaVivo
        partidoId="p"
        estadoPartido="en_juego"
        localId="e1"
        visitaId="e2"
        minutoAuto={null}
        inicioEn={null}
        finEn={null}
        minutoFin={null}

        mvpJugadorId={null}
        convocatorias={convocados}
        eventos={[evento("ev1", "j1", "gol"), evento("ev2", "j2", "penal")]}
        nombreJugador={(id) => nombres[id] ?? id}
        nombreEquipo={() => "Los Pibes"}
        onCambio={onCambio}
      />,
    );

    expect(screen.queryByRole("button", { name: "Quitar gol de Luis" })).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Quitar gol de Juan" }));
    expect(screen.getByText("Quitar gol de Juan")).toBeInTheDocument();
    expect(screen.getByLabelText("Borrar gol de Juan")).toBeInTheDocument();
    expect(screen.queryByLabelText("Borrar gol de Pedro")).not.toBeInTheDocument();

    await user.click(screen.getByLabelText("Borrar gol de Juan"));
    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        expect.stringContaining("/eventos/ev1"),
        expect.objectContaining({ method: "DELETE" }),
      );
    });
    expect(fetchMock).not.toHaveBeenCalledWith(
      expect.stringContaining("/eventos/ev2"),
      expect.objectContaining({ method: "DELETE" }),
    );
    expect(onCambio).toHaveBeenCalled();

    await user.keyboard("{Escape}");
    await waitFor(() => {
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    });
    rerender(
      <CargaVivo
        partidoId="p"
        estadoPartido="en_juego"
        localId="e1"
        visitaId="e2"
        minutoAuto={null}
        inicioEn={null}
        finEn={null}
        minutoFin={null}

        mvpJugadorId={null}
        convocatorias={convocados}
        eventos={[evento("ev2", "j2", "penal")]}
        nombreJugador={(id) => nombres[id] ?? id}
        nombreEquipo={() => "Los Pibes"}
        onCambio={onCambio}
      />,
    );
    expect(screen.queryByRole("button", { name: "Quitar gol de Juan" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Quitar gol de Pedro" })).toBeInTheDocument();
    vi.unstubAllGlobals();
  });

  it("quitar muestra el minuto del gol cuando existe", async () => {
    const user = userEvent.setup();
    vi.stubGlobal("fetch", mockDetalle());
    render(
      <CargaVivo
        partidoId="p"
        estadoPartido="en_juego"
        localId="e1"
        visitaId="e2"
        minutoAuto={null}
        inicioEn={null}
        finEn={null}
        minutoFin={null}

        mvpJugadorId={null}
        convocatorias={convocados}
        eventos={[evento("ev1", "j1", "gol", 23), evento("ev2", "j1", "penal")]}
        nombreJugador={(id) => nombres[id] ?? id}
        nombreEquipo={() => "Los Pibes"}
        onCambio={vi.fn()}
      />,
    );

    await user.click(screen.getByRole("button", { name: "Quitar gol de Juan" }));
    expect(screen.getByText("Quitar gol de Juan")).toBeInTheDocument();
    expect(screen.getByText(/23'/)).toBeInTheDocument();
    vi.unstubAllGlobals();
  });

  it("quitar tarjeta muestra texto sin iconos", async () => {
    const user = userEvent.setup();
    vi.stubGlobal("fetch", mockDetalle());
    render(
      <CargaVivo
        partidoId="p"
        estadoPartido="en_juego"
        localId="e1"
        visitaId="e2"
        minutoAuto={null}
        inicioEn={null}
        finEn={null}
        minutoFin={null}

        mvpJugadorId={null}
        convocatorias={convocados}
        eventos={[evento("ev1", "j1", "amarilla", 45)]}
        nombreJugador={(id) => nombres[id] ?? id}
        nombreEquipo={() => "Los Pibes"}
        onCambio={vi.fn()}
      />,
    );

    await user.click(screen.getByRole("button", { name: "Quitar gol de Juan" }));
    expect(screen.getByText(/T\. amarilla/)).toBeInTheDocument();
    expect(screen.getByText(/45'/)).toBeInTheDocument();
    expect(screen.getByLabelText("Borrar gol de Juan").closest("li")?.querySelector("svg")).toBeNull();
    vi.unstubAllGlobals();
  });

  it("sin botones anidados y controles con target táctil", () => {
    vi.stubGlobal("fetch", mockDetalle());
    const { container } = render(
      <CargaVivo
        partidoId="p"
        estadoPartido="en_juego"
        localId="e1"
        visitaId="e2"
        minutoAuto={null}
        inicioEn={null}
        finEn={null}
        minutoFin={null}

        mvpJugadorId={null}
        convocatorias={convocados}
        eventos={[evento("ev1", "j1", "gol")]}
        nombreJugador={(id) => nombres[id] ?? id}
        nombreEquipo={() => "Los Pibes"}
        onCambio={vi.fn()}
      />,
    );

    expect(container.querySelectorAll("button button")).toHaveLength(0);
    expect(container.querySelectorAll("button a, a button")).toHaveLength(0);
    const quitar = screen.getByRole("button", { name: "Quitar gol de Juan" });
    expect(quitar.className).toContain("min-h-11");
    expect(quitar.className).toContain("min-w-11");
    vi.unstubAllGlobals();
  });

  it("cronología colapsada sigue expandible y es de solo lectura", async () => {    const user = userEvent.setup();
    vi.stubGlobal("fetch", mockDetalle());
    render(
      <CargaVivo
        partidoId="p"
        estadoPartido="en_juego"
        localId="e1"
        visitaId="e2"
        minutoAuto={null}
        inicioEn={null}
        finEn={null}
        minutoFin={null}

        mvpJugadorId={null}
        convocatorias={convocados}
        eventos={[evento("ev1", "j1", "gol"), evento("ev2", "j2", "penal")]}
        nombreJugador={(id) => nombres[id] ?? id}
        nombreEquipo={() => "Los Pibes"}
        onCambio={vi.fn()}
      />,
    );

    expect(screen.queryByLabelText("Penal de Pedro")).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /Cronología \(2\)/ }));
    expect(await screen.findByLabelText("Penal de Pedro")).toBeInTheDocument();
    expect(screen.getByLabelText("Gol de Juan")).toBeInTheDocument();
    vi.unstubAllGlobals();
  });
});

describe("CargaVivo lista unificada", () => {
  const nombres: Record<string, string> = { j1: "Juan", j2: "Pedro", e1: "Alfa", e2: "Beta" };
  const base: Convocatoria[] = [
    { id: "c1", partidoId: "p", jugadorId: "j1", equipoId: "e1", estado: "convocado", createdBy: null, createdAt: null },
    { id: "c2", partidoId: "p", jugadorId: "j2", equipoId: "e1", estado: "ausente", createdBy: null, createdAt: null },
  ];
  const golJ1: Evento = {
    id: "ev1", partidoId: "p", jugadorId: "j1", equipoId: "e1", tipo: "gol", minuto: 10, createdBy: null, createdAt: null,
  };

  function mockApi() {
    return vi.fn(async (url: string | URL, init?: RequestInit): Promise<Response> => {
      const u = String(url);
      const m = init?.method ?? "GET";
      if (m === "POST" && u.endsWith("/convocatorias")) {
        return new Response(JSON.stringify({ creados: [{ id: "c9" }, { id: "c10" }], omitidos: [] }), { status: 201 });
      }
      if (m === "GET" && u.endsWith("/jugadores")) {
        return new Response(JSON.stringify([{ id: "j9", nombre: "Diego", posiciones: [] }, { id: "j10", nombre: "Martin", posiciones: [] }]), { status: 200 });
      }
      if (m === "DELETE") return new Response(null, { status: 204 });
      return new Response(JSON.stringify({ id: "c1" }), { status: 200 });
    });
  }

  function renderUni(estado: "programado" | "en_juego" | "finalizado" | "suspendido" = "en_juego", onCambio: () => void = vi.fn()) {
    return render(
      <CargaVivo
        partidoId="p"
        estadoPartido={estado}
        localId="e1"
        visitaId="e2"
        minutoAuto={null}
        inicioEn={null}
        finEn={null}
        minutoFin={null}

        mvpJugadorId={null}
        convocatorias={base}
        eventos={[]}
        nombreJugador={(id) => nombres[id] ?? id}
        nombreEquipo={(id) => nombres[id] ?? id}
        onCambio={onCambio}
      />,
    );
  }

  it("ausente visible y su sheet ofrece Presente/Quitar/GOL", async () => {
    const user = userEvent.setup();
    const fetchMock = mockApi();
    vi.stubGlobal("fetch", fetchMock);
    renderUni();

    expect(screen.getByText("(ausente)")).toBeInTheDocument();
    await user.click(screen.getByText("Pedro"));
    expect(await screen.findByText("GOL")).toBeInTheDocument();
    expect(screen.getByText("Presente")).toBeInTheDocument();
    expect(screen.getByText("Desconvocar")).toBeInTheDocument();

    await user.click(screen.getByText("Presente"));
    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        expect.stringContaining("/convocatorias/c2"),
        expect.objectContaining({ method: "PATCH" }),
      );
    });
    const [, init] = fetchMock.mock.calls.find(([, i]) => (i as RequestInit).method === "PATCH") as unknown as [string, RequestInit];
    expect(JSON.parse(init.body as string) as unknown).toMatchObject({ estado: "convocado" });
    vi.unstubAllGlobals();
  });

  it("quitar en dos pasos hace DELETE", async () => {
    const user = userEvent.setup();
    const fetchMock = mockApi();
    vi.stubGlobal("fetch", fetchMock);
    const onCambio = vi.fn();
    renderUni("en_juego", onCambio);

    await user.click(screen.getByText("Juan"));
    await user.click(await screen.findByText("Desconvocar"));
    await user.click(screen.getByText("Confirmar"));

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        expect.stringContaining("/convocatorias/c1"),
        expect.objectContaining({ method: "DELETE" }),
      );
    });
    expect(onCambio).toHaveBeenCalled();
    vi.unstubAllGlobals();
  });

  it("quitar bloqueado si tiene goles", async () => {
    const user = userEvent.setup();
    const fetchMock = mockApi();
    vi.stubGlobal("fetch", fetchMock);
    render(
      <CargaVivo
        partidoId="p"
        estadoPartido="en_juego"
        localId="e1"
        visitaId="e2"
        minutoAuto={null}
        inicioEn={null}
        finEn={null}
        minutoFin={null}

        mvpJugadorId={null}
        convocatorias={base}
        eventos={[golJ1]}
        nombreJugador={(id) => nombres[id] ?? id}
        nombreEquipo={(id) => nombres[id] ?? id}
        onCambio={vi.fn()}
      />,
    );

    await user.click(screen.getByText("Juan"));
    await user.click(await screen.findByText("Desconvocar"));
    await user.click(screen.getByText("Confirmar"));

    await waitFor(() => {
      expect(screen.getByText(/tiene goles registrados/)).toBeInTheDocument();
    });
    expect(fetchMock).not.toHaveBeenCalledWith(
      expect.stringContaining("/convocatorias/"),
      expect.objectContaining({ method: "DELETE" }),
    );
    vi.unstubAllGlobals();
  });

  it("agregar por equipo: multiseleccion en un solo POST con toast", async () => {
    const user = userEvent.setup();
    const fetchMock = mockApi();
    vi.stubGlobal("fetch", fetchMock);
    const onCambio = vi.fn();
    renderUni("en_juego", onCambio);

    await user.click(screen.getAllByText("+ Agregar jugador")[0] as HTMLElement);
    expect(await screen.findByText("Alfa · Agregar")).toBeInTheDocument();
    await user.click(await screen.findByText("Diego"));
    await user.click(await screen.findByText("Martin"));
    expect(screen.getByText("Agregar (2)")).toBeInTheDocument();

    await user.click(screen.getByText("Agregar (2)"));

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        expect.stringContaining("/partidos/p/convocatorias"),
        expect.objectContaining({ method: "POST" }),
      );
    });
    const posts = fetchMock.mock.calls.filter(([, i]) => (i as RequestInit).method === "POST");
    expect(posts).toHaveLength(1);
    const [, init] = posts[0] as unknown as [string, RequestInit];
    expect(JSON.parse(init.body as string) as unknown).toMatchObject({ equipoId: "e1", jugadorIds: ["j9", "j10"] });
    expect(onCambio).toHaveBeenCalledTimes(1);
    expect(await screen.findByText("2 jugadores agregados")).toBeInTheDocument();
    vi.unstubAllGlobals();
  });

  it("filtro por nombre reduce la lista y sin seleccion no confirma", async () => {
    const user = userEvent.setup();
    vi.stubGlobal("fetch", mockApi());
    renderUni("en_juego");

    await user.click(screen.getAllByText("+ Agregar jugador")[0] as HTMLElement);
    await screen.findByText("Alfa · Agregar");
    expect(screen.getByText("Agregar (0)")).toBeDisabled();

    await user.type(screen.getByPlaceholderText("Filtrar por nombre"), "mar");
    await waitFor(() => {
      expect(screen.queryByText("Diego")).not.toBeInTheDocument();
    });
    expect(screen.getByText("Martin")).toBeInTheDocument();
    vi.unstubAllGlobals();
  });

  it("programado no ofrece goles en el sheet", async () => {
    const user = userEvent.setup();
    vi.stubGlobal("fetch", mockApi());
    renderUni("programado");

    await user.click(screen.getByText("Juan"));
    expect(await screen.findByText("Ausente")).toBeInTheDocument();
    expect(screen.getByText("Desconvocar")).toBeInTheDocument();
    expect(screen.queryByText("GOL")).not.toBeInTheDocument();
    expect(screen.getAllByText("+ Agregar jugador")).toHaveLength(2);
    vi.unstubAllGlobals();
  });
});

describe("CargaVivo minuto automatico", () => {
  it("con reloj en marcha muestra auto y envia sin campo", async () => {
    const user = userEvent.setup();
    const fetchMock = mockDetalle();
    vi.stubGlobal("fetch", fetchMock);
    render(
      <CargaVivo
        partidoId="p"
        estadoPartido="en_juego"
        localId="e1"
        visitaId="e2"
        minutoAuto={64}
        inicioEn="2026-03-01T15:00:00Z"
        finEn={null}
        minutoFin={null}

        mvpJugadorId={null}
        convocatorias={conv}
        eventos={[]}
        nombreJugador={() => "Juan"}
        nombreEquipo={() => "Los Pibes"}
        onCambio={vi.fn()}
      />,
    );

    await user.click(screen.getByText("Juan"));
    expect(await screen.findByText("Minuto: 64' (auto)")).toBeInTheDocument();
    expect(screen.queryByLabelText("Minuto (opcional)")).not.toBeInTheDocument();
    await user.click(screen.getByText("GOL"));

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        expect.stringContaining("/partidos/p/eventos"),
        expect.objectContaining({ method: "POST" }),
      );
    });
    const [, init] = fetchMock.mock.calls.find(([, i]) => (i as RequestInit).method === "POST") as unknown as [string, RequestInit];
    expect(JSON.parse(init.body as string) as unknown).toMatchObject({ minuto: 64 });
    vi.unstubAllGlobals();
  });

  it("hitos inicio y fin en cronologia", async () => {
    vi.stubGlobal("fetch", mockDetalle());
    render(
      <CargaVivo
        partidoId="p"
        estadoPartido="finalizado"
        localId="e1"
        visitaId="e2"
        minutoAuto={null}
        inicioEn="2026-03-01T15:00:00Z"
        finEn="2026-03-01T16:33:00Z"
        minutoFin={94}

        mvpJugadorId={null}
        convocatorias={conv}
        eventos={[]}
        nombreJugador={() => "Juan"}
        nombreEquipo={() => "Los Pibes"}
        onCambio={vi.fn()}
      />,
    );

    expect(await screen.findByText(/^Inicio \d{2}:\d{2}$/)).toBeInTheDocument();
    expect(screen.getByText(/^Fin \d{2}:\d{2} · 94'$/)).toBeInTheDocument();
    vi.unstubAllGlobals();
  });
});

describe("CargaVivo suspendido", () => {
  it("lista visible sin acciones", async () => {
    const user = userEvent.setup();
    vi.stubGlobal("fetch", mockDetalle());
    render(
      <CargaVivo
        partidoId="p"
        estadoPartido="suspendido"
        localId="e1"
        visitaId="e2"
        minutoAuto={null}
        inicioEn={null}
        finEn={null}
        minutoFin={null}

        mvpJugadorId={null}
        convocatorias={conv}
        eventos={[]}
        nombreJugador={() => "Juan"}
        nombreEquipo={() => "Los Pibes"}
        onCambio={vi.fn()}
      />,
    );

    expect(screen.getByText("Juan")).toBeInTheDocument();
    expect(screen.queryByText("+ Agregar jugador")).not.toBeInTheDocument();
    const fila = screen.getByText("Juan").closest("button");
    expect(fila).toBeDisabled();
    await user.click(fila as HTMLElement);
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    vi.unstubAllGlobals();
  });
});

describe("CargaVivo MVP", () => {
  const convMvp: Convocatoria[] = [
    { id: "c1", partidoId: "p", jugadorId: "j1", equipoId: "e1", estado: "convocado", createdBy: null, createdAt: null },
    { id: "c2", partidoId: "p", jugadorId: "j2", equipoId: "e1", estado: "ausente", createdBy: null, createdAt: null },
  ];

  function renderMvp(opts: { estado: "finalizado" | "en_juego"; mvp: string | null; fetchMock: ReturnType<typeof vi.fn> }) {
    vi.stubGlobal("fetch", opts.fetchMock);
    return render(
      <CargaVivo
        partidoId="p"
        estadoPartido={opts.estado}
        localId="e1"
        visitaId="e2"
        minutoAuto={null}
        inicioEn={null}
        finEn={null}
        minutoFin={null}
        mvpJugadorId={opts.mvp}
        convocatorias={convMvp}
        eventos={[]}
        nombreJugador={(id) => (id === "j1" ? "Juan" : "Pedro")}
        nombreEquipo={() => "Los Pibes"}
        onCambio={vi.fn()}
      />,
    );
  }

  function mockMvp(status = 200, body: unknown = { id: "p" }) {
    return vi.fn(async (_url: string | URL, init?: RequestInit): Promise<Response> => {
      if (init?.method === "PUT") {
        return new Response(JSON.stringify(body), { status });
      }
      return new Response("[]", { status: 200 });
    });
  }

  it("muestra 'Marcar MVP' en partido finalizado para convocado presente", async () => {
    const user = userEvent.setup();
    renderMvp({ estado: "finalizado", mvp: null, fetchMock: mockMvp() });
    await user.click(screen.getByText("Juan"));
    expect(screen.getByRole("button", { name: "Marcar MVP" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Quitar MVP" })).not.toBeInTheDocument();
  });

  it("no muestra botones MVP fuera de finalizado", async () => {
    const user = userEvent.setup();
    renderMvp({ estado: "en_juego", mvp: null, fetchMock: mockMvp() });
    await user.click(screen.getByText("Juan"));
    expect(screen.queryByRole("button", { name: "Marcar MVP" })).not.toBeInTheDocument();
  });

  it("no muestra botones MVP para un jugador ausente", async () => {
    const user = userEvent.setup();
    renderMvp({ estado: "finalizado", mvp: null, fetchMock: mockMvp() });
    await user.click(screen.getByText("Pedro"));
    expect(screen.queryByRole("button", { name: "Marcar MVP" })).not.toBeInTheDocument();
  });

  it("muestra la marca ⭐ MVP en el jugador MVP", () => {
    renderMvp({ estado: "finalizado", mvp: "j1", fetchMock: mockMvp() });
    expect(screen.getByText(/⭐ MVP/)).toBeInTheDocument();
  });

  it("'Quitar MVP' envía PUT con jugadorId null", async () => {
    const user = userEvent.setup();
    const fetchMock = mockMvp();
    renderMvp({ estado: "finalizado", mvp: "j1", fetchMock });
    await user.click(screen.getByText("Juan"));
    await user.click(screen.getByRole("button", { name: "Quitar MVP" }));
    await waitFor(() => {
      const put = fetchMock.mock.calls.find(([, init]) => (init as RequestInit | undefined)?.method === "PUT");
      expect(put).toBeDefined();
      expect(String(put?.[0])).toMatch(/\/partidos\/p\/mvp$/);
      expect(JSON.parse(String((put?.[1] as RequestInit).body))).toEqual({ jugadorId: null });
    });
  });

  it("muestra el mensaje de regla de negocio (422) y mantiene el panel abierto", async () => {
    const user = userEvent.setup();
    renderMvp({
      estado: "finalizado",
      mvp: null,
      fetchMock: mockMvp(422, { code: "UNPROCESSABLE", message: "Solo se puede elegir como MVP a un jugador convocado al partido." }),
    });
    await user.click(screen.getByText("Juan"));
    await user.click(screen.getByRole("button", { name: "Marcar MVP" }));
    expect(await screen.findByText("Solo se puede elegir como MVP a un jugador convocado al partido.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Marcar MVP" })).toBeInTheDocument();
  });

  it("error no-422 muestra el texto genérico", async () => {
    const user = userEvent.setup();
    renderMvp({ estado: "finalizado", mvp: null, fetchMock: mockMvp(500, { error: "boom" }) });
    await user.click(screen.getByText("Juan"));
    await user.click(screen.getByRole("button", { name: "Marcar MVP" }));
    expect(await screen.findByText("No se pudo guardar el MVP.")).toBeInTheDocument();
  });
});

describe("CargaVivo alineación automática (HU-ALN-01)", () => {
  function renderEstado(estado: "programado" | "en_juego" | "finalizado" | "suspendido") {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("[]", { status: 200 })));
    return render(
      <CargaVivo
        partidoId="p"
        estadoPartido={estado}
        localId="e1"
        visitaId="e2"
        minutoAuto={null}
        inicioEn={null}
        finEn={null}
        minutoFin={null}
        mvpJugadorId={null}
        convocatorias={conv}
        eventos={[]}
        nombreJugador={() => "Juan"}
        nombreEquipo={() => "Los Pibes"}
        onCambio={vi.fn()}
      />,
    );
  }

  it("muestra el link 'Alinear automáticamente' solo en partidos programados", async () => {
    const { unmount } = renderEstado("programado");
    expect(await screen.findByText("Alinear automáticamente")).toBeInTheDocument();
    unmount();
    vi.unstubAllGlobals();

    for (const estado of ["en_juego", "finalizado", "suspendido"] as const) {
      const r = renderEstado(estado);
      await waitFor(() => { expect(screen.queryByText("Alinear automáticamente")).not.toBeInTheDocument(); });
      r.unmount();
      vi.unstubAllGlobals();
    }
  });

  it("el link aparece antes de la Cronología", async () => {
    renderEstado("programado");
    const link = await screen.findByText("Alinear automáticamente");
    const cronologia = screen.getByRole("button", { name: /cronolog/i });
    expect(link.compareDocumentPosition(cronologia) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    vi.unstubAllGlobals();
  });
});

describe("CargaVivo equipo solo marcador (HU-SMR-01)", () => {
  function renderSoloMarcador(estado: "en_juego" | "finalizado" = "en_juego", eventos: Evento[] = [], onCambio = vi.fn()) {
    return render(
      <CargaVivo
        partidoId="p"
        estadoPartido={estado}
        localId="e1"
        visitaId="e2"
        minutoAuto={null}
        inicioEn={null}
        finEn={null}
        minutoFin={null}
        mvpJugadorId={null}
        convocatorias={conv}
        eventos={eventos}
        nombreJugador={() => "Juan"}
        nombreEquipo={(id) => (id === "e1" ? "Los Pibes" : "Catorce")}
        onCambio={onCambio}
      />,
    );
  }

  it("oculta '+ Agregar jugador' solo en el equipo sin convocatoria", () => {
    renderSoloMarcador();
    // Local (con convocatoria) conserva el botón; visita (solo marcador) no.
    expect(screen.getAllByText("+ Agregar jugador")).toHaveLength(1);
    expect(screen.getByText("Sin convocatoria — solo marcador")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Cargar goles y tarjetas" })).toBeInTheDocument();
  });

  it("sheet de solo marcador ofrece los 5 tipos y minuto opcional", async () => {
    const user = userEvent.setup();
    renderSoloMarcador();
    await user.click(screen.getByRole("button", { name: "Cargar goles y tarjetas" }));
    for (const txt of ["GOL", "AUTOGOL", "PENAL", "T. AMARILLA", "T. ROJA"]) {
      expect(screen.getByText(txt)).toBeInTheDocument();
    }
    expect(screen.getByLabelText("Minuto (opcional)")).toBeInTheDocument();
  });

  it("registra gol sin jugadorId y permite Deshacer", async () => {
    const user = userEvent.setup();
    const fetchMock = mockDetalle();
    vi.stubGlobal("fetch", fetchMock);
    const onCambio = vi.fn();
    renderSoloMarcador("en_juego", [], onCambio);

    await user.click(screen.getByRole("button", { name: "Cargar goles y tarjetas" }));
    await user.click(screen.getByText("GOL"));

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(expect.stringContaining("/partidos/p/eventos"), expect.objectContaining({ method: "POST" }));
    });
    const [, init] = fetchMock.mock.calls.find(([, i]) => (i as RequestInit).method === "POST") as unknown as [string, RequestInit];
    const body = JSON.parse(init.body as string) as Record<string, unknown>;
    expect(body).toMatchObject({ equipoId: "e2", tipo: "gol", minuto: null });
    expect(body).not.toHaveProperty("jugadorId");

    await user.click(screen.getByText("Deshacer"));
    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(expect.stringContaining("/eventos/ev9"), expect.objectContaining({ method: "DELETE" }));
    });
    expect(onCambio).toHaveBeenCalled();
    vi.unstubAllGlobals();
  });

  it("cuenta goles de equipo en el encabezado y no los atribuye a jugadores", () => {
    const eventos: Evento[] = [
      { id: "a", partidoId: "p", jugadorId: null, equipoId: "e2", tipo: "gol", minuto: 10, createdBy: null, createdAt: null },
      { id: "b", partidoId: "p", jugadorId: null, equipoId: "e1", tipo: "autogol", minuto: 20, createdBy: null, createdAt: null },
    ];
    renderSoloMarcador("en_juego", eventos);
    // e2 recibe su gol y el autogol de e1 (suma al rival).
    expect(screen.getByRole("heading", { name: /Catorce.*2 gol\(es\)/ })).toBeInTheDocument();
  });

  it("en finalizado la sheet sigue disponible", async () => {
    const user = userEvent.setup();
    renderSoloMarcador("finalizado");
    await user.click(screen.getByRole("button", { name: "Cargar goles y tarjetas" }));
    expect(screen.getByText("PENAL")).toBeInTheDocument();
  });

  it("ambos equipos solo marcador: no hay botones de agregar jugador", () => {
    render(
      <CargaVivo
        partidoId="p"
        estadoPartido="en_juego"
        localId="e1"
        visitaId="e2"
        minutoAuto={null}
        inicioEn={null}
        finEn={null}
        minutoFin={null}
        mvpJugadorId={null}
        convocatorias={[]}
        eventos={[]}
        nombreJugador={() => "Juan"}
        nombreEquipo={(id) => (id === "e1" ? "Los Pibes" : "Catorce")}
        onCambio={vi.fn()}
      />,
    );
    expect(screen.queryByText("+ Agregar jugador")).not.toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: "Cargar goles y tarjetas" })).toHaveLength(2);
  });
});
