import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { PartidoManagePage } from "./PartidoManagePage";
import type { PartidoDetalle } from "../api/types";

const detalle: PartidoDetalle = {
  id: "p1",
  ligaId: "l1",
  localId: "e1",
  visitaId: "e2",
  fecha: "2026-03-01T15:00:00Z",
  estado: "programado",
  fase: "fecha 1",
  idaDe: null,
  penalesLocal: null,
  penalesVisita: null,
  clasificadoId: null,
  inicioEn: null,
  pausaDesde: null,
  pausaAcumSeg: 0,
  finEn: null,
  mvpJugadorId: null,
  createdBy: null,
  createdAt: null,
  marcador: { local: 0, visita: 0 },
  convocatorias: [
    { id: "c1", partidoId: "p1", jugadorId: "j1", equipoId: "e1", estado: "convocado", createdBy: null, createdAt: null },
  ],
  eventos: [],
};

function mockFetch(estado: string = "programado") {
  return vi.fn(async (url: unknown, init?: RequestInit): Promise<Response> => {
    const u = String(url);
    if (u.endsWith("/partidos/p1")) return new Response(JSON.stringify({ ...detalle, estado }), { status: 200 });
    if ((u.endsWith("/equipos") || u.endsWith("/equipos/buscar"))) {
      return new Response(
        JSON.stringify([
          { id: "e1", nombre: "Alfa" },
          { id: "e2", nombre: "Beta" },
        ]),
        { status: 200 },
      );
    }
    if ((u.endsWith("/jugadores") || u.endsWith("/jugadores/buscar"))) {
      return new Response(JSON.stringify([{ id: "j1", nombre: "Juan", posiciones: [] }]), { status: 200 });
    }
    if (u.endsWith("/ligas/l1")) {
      return new Response(
        JSON.stringify({ id: "l1", nombre: "Apertura", formato: "liga", idaVuelta: false, createdBy: null, createdAt: null }),
        { status: 200 },
      );
    }
    return new Response("[]", { status: 200 });
  });
}

function renderPage() {
  return render(
    <MemoryRouter initialEntries={["/admin/partidos/p1"]}>
      <Routes>
        <Route path="/admin/partidos/:id" element={<PartidoManagePage />} />
      </Routes>
    </MemoryRouter>,
  );
}

describe("convocatoria unificada", () => {
  beforeEach(() => {
    vi.unstubAllGlobals();
  });

  it("lista unica visible en programado sin tarjeta Convocados", async () => {
    vi.stubGlobal("fetch", mockFetch());
    renderPage();

    expect(await screen.findByText("Convocatoria y goles")).toBeInTheDocument();
    expect(screen.queryByText("Convocados")).not.toBeInTheDocument();
    expect(screen.queryByText("Cargar goles")).not.toBeInTheDocument();
    expect(screen.getByText("Juan")).toBeInTheDocument();
    expect(screen.getAllByText("+ Agregar jugador")).toHaveLength(2);
    vi.unstubAllGlobals();
  });

  it("sheet en programado no ofrece goles", async () => {
    const user = userEvent.setup();
    vi.stubGlobal("fetch", mockFetch());
    renderPage();

    await user.click(await screen.findByText("Juan"));
    expect(await screen.findByText("Ausente")).toBeInTheDocument();
    expect(screen.getByText("Desconvocar")).toBeInTheDocument();
    expect(screen.queryByText("GOL")).not.toBeInTheDocument();
    vi.unstubAllGlobals();
  });
});

describe("penales colapsable en gestion", () => {
  beforeEach(() => {
    vi.unstubAllGlobals();
  });

  it("card Penales se colapsa y expande al tocar su cabecera, igual que Cronologia", async () => {
    const user = userEvent.setup();
    vi.stubGlobal("fetch", mockFetch());
    renderPage();

    const boton = await screen.findByRole("button", { name: /Penales \(definición\)/ });

    expect(screen.queryByLabelText("Penales local")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Guardar penales" })).not.toBeInTheDocument();

    await user.click(boton);
    expect(screen.getByLabelText("Penales local")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Guardar penales" })).toBeInTheDocument();

    await user.click(boton);
    expect(screen.queryByLabelText("Penales local")).not.toBeInTheDocument();
    vi.unstubAllGlobals();
  });
});

describe("cronometro en gestion", () => {
  beforeEach(() => {
    vi.unstubAllGlobals();
  });

  function mockEnJuego() {
    return vi.fn(async (url: unknown, init?: RequestInit): Promise<Response> => {
      const u = String(url);
      if ((init?.method ?? "GET") === "POST" && u.endsWith("/pausa")) {
        return new Response(JSON.stringify({ id: "p1" }), { status: 200 });
      }
      if (u.endsWith("/partidos/p1")) {
        return new Response(JSON.stringify({
          ...detalle,
          estado: "en_juego",
          inicioEn: new Date(Date.now() - 65 * 60_000).toISOString(),
        }), { status: 200 });
      }
      if ((u.endsWith("/equipos") || u.endsWith("/equipos/buscar"))) {
        return new Response(JSON.stringify([{ id: "e1", nombre: "Alfa" }, { id: "e2", nombre: "Beta" }]), { status: 200 });
      }
      if ((u.endsWith("/jugadores") || u.endsWith("/jugadores/buscar"))) {
        return new Response(JSON.stringify([{ id: "j1", nombre: "Juan", posiciones: [] }]), { status: 200 });
      }
      return new Response("[]", { status: 200 });
    });
  }

  it("boton deshabilitado con aviso antes de la fecha", async () => {
    const futura = new Date(Date.now() + 3_600_000).toISOString();
    const fetchMock = vi.fn(async (url: unknown): Promise<Response> => {
      const u = String(url);
      if (u.endsWith("/partidos/p1")) return new Response(JSON.stringify({ ...detalle, fecha: futura }), { status: 200 });
      if ((u.endsWith("/equipos") || u.endsWith("/equipos/buscar"))) {
        return new Response(JSON.stringify([{ id: "e1", nombre: "Alfa" }, { id: "e2", nombre: "Beta" }]), { status: 200 });
      }
      if ((u.endsWith("/jugadores") || u.endsWith("/jugadores/buscar"))) {
        return new Response(JSON.stringify([{ id: "j1", nombre: "Juan", posiciones: [] }]), { status: 200 });
      }
      return new Response("[]", { status: 200 });
    });
    vi.stubGlobal("fetch", fetchMock);
    renderPage();

    const btn = await screen.findByText("Poner en juego");
    expect(btn.closest("button")).toBeDisabled();
    expect(screen.getByText(/Disponible desde/)).toBeInTheDocument();
    vi.unstubAllGlobals();
  });

  it("card visible en juego con pausar y POST pausa", async () => {
    const user = userEvent.setup();
    const fetchMock = mockEnJuego();
    vi.stubGlobal("fetch", fetchMock);
    renderPage();

    expect(await screen.findByText("EN JUEGO")).toBeInTheDocument();
    expect(screen.getByText("Pausar")).toBeInTheDocument();
    await user.click(screen.getByText("Pausar"));

    await screen.findByText("EN JUEGO");
    const post = fetchMock.mock.calls.find(([u, i]) => String(u).endsWith("/pausa") && (i as RequestInit).method === "POST");
    expect(post).toBeDefined();
    expect(JSON.parse(((post as unknown[])[1] as RequestInit).body as string) as unknown).toMatchObject({ pausada: true });
    vi.unstubAllGlobals();
  });
});

describe("editar fecha de programacion", () => {
  beforeEach(() => { vi.unstubAllGlobals(); });

  function mockFutura() {
    const futura = new Date(Date.now() + 3_600_000).toISOString();
    return vi.fn(async (url: unknown, init?: RequestInit): Promise<Response> => {
      const u = String(url);
      if (u.endsWith("/partidos/p1")) return new Response(JSON.stringify({ ...detalle, fecha: futura }), { status: 200 });
      if (u.endsWith("/equipos") || u.endsWith("/equipos/buscar")) return new Response(JSON.stringify([{ id: "e1", nombre: "Alfa" }, { id: "e2", nombre: "Beta" }]), { status: 200 });
      if (u.endsWith("/jugadores") || u.endsWith("/jugadores/buscar")) return new Response(JSON.stringify([{ id: "j1", nombre: "Juan", posiciones: [] }]), { status: 200 });
      return new Response("[]", { status: 200 });
    });
  }

  it("icono editar junto a Disponible desde abre datetime-local y guarda con PATCH", async () => {
    const user = userEvent.setup();
    const fetchMock = mockFutura();
    vi.stubGlobal("fetch", fetchMock);
    renderPage();
    expect(await screen.findByText(/Disponible desde/)).toBeInTheDocument();
    const editar = screen.getByRole("button", { name: "Editar fecha de programación" });
    expect(editar.querySelector("svg")).not.toBeNull();
    await user.click(editar);
    const input = (await screen.findByLabelText("Fecha y hora")) as HTMLInputElement;
    expect(input).toHaveAttribute("type", "datetime-local");
    expect(input.value).not.toBe("");
    fireEvent.change(input, { target: { value: "2027-01-15T10:30" } });
    await user.click(screen.getByRole("button", { name: "Guardar fecha" }));
    await waitFor(() => { expect(fetchMock).toHaveBeenCalledWith(expect.stringContaining("/partidos/p1"), expect.objectContaining({ method: "PATCH" })); });
    const patch = fetchMock.mock.calls.find(([, i]) => (i as RequestInit | undefined)?.method === "PATCH") as unknown as [string, RequestInit];
    expect(JSON.parse(patch[1].body as string) as unknown).toMatchObject({ fecha: new Date("2027-01-15T10:30").toISOString() });
    vi.unstubAllGlobals();
  });

  it("cancelar cierra el editor sin guardar", async () => {
    const user = userEvent.setup();
    const fetchMock = mockFutura();
    vi.stubGlobal("fetch", fetchMock);
    renderPage();
    await user.click(await screen.findByRole("button", { name: "Editar fecha de programación" }));
    expect(await screen.findByLabelText("Fecha y hora")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Cancelar" }));
    expect(screen.queryByLabelText("Fecha y hora")).not.toBeInTheDocument();
    expect(fetchMock.mock.calls.some(([, i]) => (i as RequestInit | undefined)?.method === "PATCH")).toBe(false);
    vi.unstubAllGlobals();
  });
});

describe("suspender partido", () => {
  beforeEach(() => {
    vi.unstubAllGlobals();
  });

  it("suspender con confirmacion hace PATCH suspendido", async () => {
    const user = userEvent.setup();
    const fetchMock = mockFetch();
    vi.stubGlobal("fetch", fetchMock);
    renderPage();

    await user.click(await screen.findByText("Suspender"));
    await user.click(screen.getByText("Confirmar"));

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        expect.stringContaining("/partidos/p1/estado"),
        expect.objectContaining({ method: "PATCH" }),
      );
    });
    const [, init] = fetchMock.mock.calls.find(([, i]) => (i as RequestInit | undefined)?.method === "PATCH") as unknown as [string, RequestInit];
    expect(JSON.parse(init.body as string) as unknown).toMatchObject({ estado: "suspendido" });
    vi.unstubAllGlobals();
  });
});

describe("finalizar con confirmacion", () => {
  beforeEach(() => {
    vi.unstubAllGlobals();
  });

  it("pide confirmar antes de finalizar", async () => {
    const user = userEvent.setup();
    const fetchMock = vi.fn(async (url: unknown, init?: RequestInit): Promise<Response> => {
      const u = String(url);
      if (u.endsWith("/partidos/p1")) {
        return new Response(JSON.stringify({ ...detalle, estado: "en_juego", inicioEn: new Date().toISOString() }), { status: 200 });
      }
      if ((u.endsWith("/equipos") || u.endsWith("/equipos/buscar"))) {
        return new Response(JSON.stringify([{ id: "e1", nombre: "Alfa" }, { id: "e2", nombre: "Beta" }]), { status: 200 });
      }
      if ((u.endsWith("/jugadores") || u.endsWith("/jugadores/buscar"))) {
        return new Response(JSON.stringify([{ id: "j1", nombre: "Juan", posiciones: [] }]), { status: 200 });
      }
      return new Response(JSON.stringify({ id: "p1" }), { status: 200 });
    });
    vi.stubGlobal("fetch", fetchMock);
    renderPage();

    await user.click(await screen.findByText("Finalizar"));
    expect(screen.getByText("Confirmar")).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalledWith(
      expect.stringContaining("/partidos/p1/estado"),
      expect.objectContaining({ method: "PATCH" }),
    );

    await user.click(screen.getByText("Confirmar"));
    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        expect.stringContaining("/partidos/p1/estado"),
        expect.objectContaining({ method: "PATCH" }),
      );
    });
    const [, init] = fetchMock.mock.calls.find(([, i]) => (i as RequestInit | undefined)?.method === "PATCH") as unknown as [string, RequestInit];
    expect(JSON.parse(init.body as string) as unknown).toMatchObject({ estado: "finalizado" });
    vi.unstubAllGlobals();
  });
});

describe("compartir en gestión", () => {
  beforeEach(() => {
    vi.unstubAllGlobals();
  });

  it("en finalizado muestra botón con enlace wa.me", async () => {
    const fetchMock = vi.fn(async (url: unknown): Promise<Response> => {
      const u = String(url);
      if (u.endsWith("/partidos/p1")) {
        return new Response(
          JSON.stringify({
            ...detalle,
            estado: "finalizado",
            marcador: { local: 2, visita: 1 },
            eventos: [
              { id: "e1", partidoId: "p1", jugadorId: "j1", equipoId: "e1", tipo: "gol", minuto: 23, createdBy: null, createdAt: null },
            ],
          }),
          { status: 200 },
        );
      }
      if ((u.endsWith("/equipos") || u.endsWith("/equipos/buscar"))) {
        return new Response(JSON.stringify([{ id: "e1", nombre: "Alfa" }, { id: "e2", nombre: "Beta" }]), { status: 200 });
      }
      if ((u.endsWith("/jugadores") || u.endsWith("/jugadores/buscar"))) {
        return new Response(JSON.stringify([{ id: "j1", nombre: "Juan", posiciones: [] }]), { status: 200 });
      }
      if (u.endsWith("/ligas/l1")) {
        return new Response(
          JSON.stringify({ id: "l1", nombre: "Apertura", formato: "liga", idaVuelta: false, createdBy: null, createdAt: null }),
          { status: 200 },
        );
      }
      return new Response("[]", { status: 200 });
    });
    vi.stubGlobal("fetch", fetchMock);
    renderPage();

    const btn = await screen.findByRole("link", { name: "Compartir" });
    expect(btn.getAttribute("href") ?? "").toContain("https://wa.me/?text=");
    expect(btn.querySelector("svg")).not.toBeNull();
    // Igual que en PartidoPage: fecha + compartir en la fila
    // secundaria justify-start (no justify-between, que empujaba el
    // botón al extremo derecho dejando el vacío en el medio), con
    // separación fija gap-x-4 y flex-wrap para pantallas angostas.
    const filaSecundaria = btn.closest("div.flex.flex-wrap.justify-start");
    expect(filaSecundaria?.textContent).toContain("Fecha de juego:");
    expect(filaSecundaria?.className).toContain("gap-x-4");
    expect(filaSecundaria?.className).not.toContain("justify-between");
    // Consistencia con PartidoPage: el marcador es la figura (text-4xl
    // font-bold) y los nombres de los equipos son fondo (font-medium).
    const h1 = screen.getByRole("heading", { level: 1 });
    expect(h1.textContent).toContain("Alfa 2 - 1 Beta");
    const spans = h1.querySelectorAll("span");
    expect(spans[0]?.className).toContain("font-medium");
    expect(spans[1]?.className).toContain("text-4xl");
    expect(spans[1]?.className).toContain("font-bold");
    expect(spans[2]?.className).toContain("font-medium");
    vi.unstubAllGlobals();
  });

  it("en programado muestra el botón y en suspendido no", async () => {
    vi.stubGlobal("fetch", mockFetch());
    renderPage();
    const btn = await screen.findByRole("link", { name: "Compartir" });
    const href = btn.getAttribute("href") ?? "";
    expect(href).toContain(encodeURIComponent("ALFA vs BETA"));
    // HU-CMP-01: el detalle de gestión ya trae Juan convocado en Alfa y Beta sin alineación.
    expect(href).toContain(encodeURIComponent("Alineación:"));
    expect(href).toContain(encodeURIComponent("*ALFA:*\n- Juan"));
    expect(href).toContain(encodeURIComponent("*BETA:*\nSin alineación"));
    vi.unstubAllGlobals();
    cleanup();

    vi.stubGlobal("fetch", mockFetch("suspendido"));
    renderPage();
    expect(await screen.findByText("Convocatoria y goles")).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Compartir" })).not.toBeInTheDocument();
    vi.unstubAllGlobals();
  });
});

describe("estados de carga y error de nombres en gestion", () => {
  beforeEach(() => {
    vi.unstubAllGlobals();
  });

  it("muestra Cargando mientras el detalle no llega", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Promise<Response>(() => {})));
    renderPage();
    expect(await screen.findByText("Cargando...")).toBeInTheDocument();
  });

  it("muestra error con Reintentar si falla el listado de equipos", async () => {
    const base = mockFetch();
    vi.stubGlobal("fetch", vi.fn(async (url: unknown, init?: RequestInit) => {
      if (String(url).endsWith("/equipos/buscar")) return new Response("boom", { status: 500 });
      return base(url, init);
    }));
    renderPage();
    expect(await screen.findByText("Reintentar")).toBeInTheDocument();
  });
});
