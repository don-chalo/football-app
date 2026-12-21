import { cleanup, render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { PartidoPage } from "./PartidoPage";
import type { PartidoDetalle } from "../api/types";

function detalle(convocatorias: PartidoDetalle["convocatorias"]): PartidoDetalle {
  return {
    id: "p1",
    ligaId: "l1",
    localId: "e1",
    visitaId: "e2",
    fecha: "2026-03-01T15:00:00Z",
    estado: "en_juego",
    fase: "",
    idaDe: null,
    penalesLocal: null,
    penalesVisita: null,
    clasificadoId: null,
    inicioEn: "2026-03-01T15:05:00Z",
    pausaDesde: null,
    pausaAcumSeg: 0,
    finEn: null,
    mvpJugadorId: null,
    createdBy: null,
    createdAt: null,
    marcador: { local: 0, visita: 0 },
    convocatorias,
    eventos: [],
  };
}

function convocatoria(id: string, jugadorId: string, equipoId: string, estado: "convocado" | "ausente"): PartidoDetalle["convocatorias"][number] {
  return { id, partidoId: "p1", jugadorId, equipoId, estado, createdBy: null, createdAt: null };
}

function mockFetch(det: PartidoDetalle) {
  return vi.fn(async (url: unknown): Promise<Response> => {
    const u = String(url);
    if (u.includes("/partidos/p1")) return new Response(JSON.stringify(det), { status: 200 });
    if ((u.endsWith("/equipos") || u.endsWith("/equipos/buscar"))) {
      return new Response(JSON.stringify([{ id: "e1", nombre: "Alfa" }, { id: "e2", nombre: "Beta" }]), { status: 200 });
    }
    if ((u.endsWith("/jugadores") || u.endsWith("/jugadores/buscar"))) {
      return new Response(
        JSON.stringify([
          { id: "j1", nombre: "Juan" },
          { id: "j2", nombre: "Pedro" },
          { id: "j3", nombre: "Luis" },
        ]),
        { status: 200 },
      );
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

function renderDetalle() {
  render(
    <MemoryRouter initialEntries={["/partidos/p1"]}>
      <Routes>
        <Route path="/partidos/:id" element={<PartidoPage />} />
      </Routes>
    </MemoryRouter>,
  );
}

describe("convocatoria en detalle", () => {
  beforeEach(() => {
    vi.unstubAllGlobals();
  });

  it("muestra columnas local y visitante sobre Goleadores", async () => {
    vi.stubGlobal("fetch", mockFetch(detalle([
      convocatoria("c1", "j1", "e1", "convocado"),
      convocatoria("c2", "j2", "e2", "convocado"),
    ])));
    renderDetalle();

    expect(await screen.findByText("Convocatoria")).toBeInTheDocument();
    expect(screen.getByText("Alfa")).toBeInTheDocument();
    expect(screen.getByText("Beta")).toBeInTheDocument();
    expect(screen.getByText("Juan")).toBeInTheDocument();
    expect(screen.getByText("Pedro")).toBeInTheDocument();
    expect(screen.getByText("Convocatoria").compareDocumentPosition(screen.getByText("Goleadores"))).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING,
    );
    expect(
      screen.getByText("Convocatoria").closest("div")?.querySelector(".grid.grid-cols-2"),
    ).not.toBeNull();
    vi.unstubAllGlobals();
  });

  it("mantiene ausentes visibles, atenuados y marcados", async () => {
    vi.stubGlobal("fetch", mockFetch(detalle([
      convocatoria("c1", "j1", "e1", "convocado"),
      convocatoria("c3", "j3", "e1", "ausente"),
    ])));
    renderDetalle();

    expect(await screen.findByText("Luis")).toBeInTheDocument();
    expect(screen.getByText("(ausente)")).toBeInTheDocument();
    expect(screen.getByText("Luis").closest("li")?.className).toContain("text-stone-400");
    vi.unstubAllGlobals();
  });

  it("muestra estados vacíos por partido y por equipo", async () => {
    vi.stubGlobal("fetch", mockFetch({ ...detalle([]), estado: "programado" }));
    renderDetalle();
    expect(await screen.findByText("Sin convocatoria cargada.")).toBeInTheDocument();
    vi.unstubAllGlobals();
    cleanup();

    // En juego sin convocatorias: ambos equipos son solo marcador.
    vi.stubGlobal("fetch", mockFetch(detalle([])));
    renderDetalle();
    expect(await screen.findAllByText("Sin convocatoria — solo marcador.")).toHaveLength(2);
    vi.unstubAllGlobals();
    cleanup();

    vi.stubGlobal("fetch", mockFetch(detalle([convocatoria("c1", "j1", "e1", "convocado")])));
    renderDetalle();
    expect(await screen.findByText("Juan")).toBeInTheDocument();
    // Visita sin convocatorias con el partido en juego: solo marcador (HU-SMR-01).
    expect(screen.getByText("Sin convocatoria — solo marcador.")).toBeInTheDocument();
    vi.unstubAllGlobals();
  });

  it("equipo solo marcador: sin filas de goleadores sin autor y cronología con el equipo", async () => {
    const det: PartidoDetalle = {
      ...detalle([convocatoria("c1", "j1", "e1", "convocado")]),
      marcador: { local: 1, visita: 0 },
      eventos: [
        { id: "ev1", partidoId: "p1", jugadorId: null, equipoId: "e2", tipo: "gol", minuto: 45, createdBy: null, createdAt: null },
        { id: "ev2", partidoId: "p1", jugadorId: "j1", equipoId: "e1", tipo: "gol", minuto: 10, createdBy: null, createdAt: null },
      ],
    };
    vi.stubGlobal("fetch", mockFetch(det));
    renderDetalle();
    expect(await screen.findByText("Goleadores")).toBeInTheDocument();
    // El gol sin jugador no genera fila de goleador: solo la del jugador con autor.
    expect(screen.getAllByText("1 gol(es)")).toHaveLength(1);
    // La cronología muestra el gol de equipo como "45' Beta — Gol".
    expect(screen.getByLabelText("Gol de Beta")).toBeInTheDocument();
    vi.unstubAllGlobals();
  });
});

describe("compartir por WhatsApp", () => {
  beforeEach(() => {
    vi.unstubAllGlobals();
  });

  function finalizado(): PartidoDetalle {
    return {
      ...detalle([]),
      estado: "finalizado",
      marcador: { local: 2, visita: 1 },
      eventos: [
        { id: "e1", partidoId: "p1", jugadorId: "j1", equipoId: "e1", tipo: "gol", minuto: 23, createdBy: null, createdAt: null },
        { id: "e2", partidoId: "p1", jugadorId: "j2", equipoId: "e2", tipo: "gol", minuto: 67, createdBy: null, createdAt: null },
      ],
    };
  }

  it("en finalizado muestra botón con enlace wa.me", async () => {
    vi.stubGlobal("fetch", mockFetch(finalizado()));
    renderDetalle();

    const btn = await screen.findByRole("link", { name: "Compartir por WhatsApp" });
    const href = btn.getAttribute("href") ?? "";
    expect(href.startsWith("https://wa.me/?text=")).toBe(true);
    expect(href).toContain(encodeURIComponent("ALFA 2 - 1 BETA"));
    expect(btn.getAttribute("target")).toBe("_blank");
    expect(btn.querySelector("svg")).not.toBeNull();
    expect(btn.closest("div.flex.items-center.justify-between")?.textContent).toContain("Fecha de juego:");
    vi.unstubAllGlobals();
  });

  it("en juego muestra el botón con header EN VIVO", async () => {
    vi.stubGlobal("fetch", mockFetch(detalle([])));
    renderDetalle();

    const btn = await screen.findByRole("link", { name: "Compartir por WhatsApp" });
    expect(btn.getAttribute("href") ?? "").toContain(encodeURIComponent("EN VIVO"));
    vi.unstubAllGlobals();
  });

  it("en programado con convocados el enlace incluye las alineaciones (HU-CMP-01)", async () => {
    const prog = detalle([convocatoria("c1", "j1", "e1", "convocado"), convocatoria("c2", "j2", "e2", "convocado")]);
    prog.estado = "programado";
    vi.stubGlobal("fetch", mockFetch(prog));
    renderDetalle();

    const btn = await screen.findByRole("link", { name: "Compartir por WhatsApp" });
    const href = btn.getAttribute("href") ?? "";
    expect(href).toContain(encodeURIComponent("Alineación:"));
    expect(href).toContain(encodeURIComponent("*ALFA:*\n- Juan"));
    expect(href).toContain(encodeURIComponent("*BETA:*\n- Pedro"));
    vi.unstubAllGlobals();
    cleanup();

    const sinConv = detalle([]);
    sinConv.estado = "programado";
    vi.stubGlobal("fetch", mockFetch(sinConv));
    renderDetalle();

    const btnSin = await screen.findByRole("link", { name: "Compartir por WhatsApp" });
    expect(btnSin.getAttribute("href") ?? "").toContain(encodeURIComponent("Sin alineación"));
    vi.unstubAllGlobals();
    cleanup();
  });

  it("en programado muestra el botón con vs y en suspendido no", async () => {
    const prog = detalle([]);
    prog.estado = "programado";
    vi.stubGlobal("fetch", mockFetch(prog));
    renderDetalle();

    const btn = await screen.findByRole("link", { name: "Compartir por WhatsApp" });
    expect(btn.getAttribute("href") ?? "").toContain(encodeURIComponent("ALFA vs BETA"));
    vi.unstubAllGlobals();
    cleanup();

    const susp = detalle([]);
    susp.estado = "suspendido";
    vi.stubGlobal("fetch", mockFetch(susp));
    renderDetalle();

    expect(await screen.findByText("Cronología")).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Compartir por WhatsApp" })).not.toBeInTheDocument();
    vi.unstubAllGlobals();
  });

  it("cronología muestra pelota en gol y tarjeta roja con etiqueta", async () => {
    const det = detalle([]);
    det.eventos = [
      { id: "e1", partidoId: "p1", jugadorId: "j1", equipoId: "e1", tipo: "gol", minuto: 23, createdBy: null, createdAt: null },
      { id: "e2", partidoId: "p1", jugadorId: "j2", equipoId: "e2", tipo: "roja", minuto: 67, createdBy: null, createdAt: null },
    ];
    vi.stubGlobal("fetch", mockFetch(det));
    renderDetalle();

    expect(await screen.findByLabelText("Gol de Juan")).toBeInTheDocument();
    expect(screen.getByLabelText("Tarjeta roja de Pedro")).toBeInTheDocument();
    expect(screen.getByLabelText("Gol de Juan").querySelector("svg")).not.toBeNull();
    vi.unstubAllGlobals();
  });
});

describe("cronometro en detalle publico", () => {
  beforeEach(() => {
    vi.unstubAllGlobals();
  });

  it("fecha sin segundos e hito de inicio en cronologia", async () => {
    vi.stubGlobal("fetch", mockFetch(detalle([])));
    renderDetalle();

    expect(await screen.findByText("Cronología")).toBeInTheDocument();
    expect(screen.getByText(/^\d{2}\/\d{2}\/\d{4} \d{2}:\d{2}$/)).toBeInTheDocument();
    expect(screen.getByText(/^Inicio \d{2}:\d{2}$/)).toBeInTheDocument();
    expect(screen.queryByText("Fin")).not.toBeInTheDocument();
    vi.unstubAllGlobals();
  });
});

describe("MVP en la card de convocatoria (HU-MVP-02)", () => {
  beforeEach(() => {
    vi.unstubAllGlobals();
  });

  it("muestra ⭐ MVP junto al jugador MVP en partido finalizado", async () => {
    const det = { ...detalle([convocatoria("c1", "j1", "e1", "convocado"), convocatoria("c2", "j2", "e2", "convocado")]), estado: "finalizado" as const, mvpJugadorId: "j2" };
    vi.stubGlobal("fetch", mockFetch(det));
    renderDetalle();

    expect(await screen.findByText("Pedro")).toBeInTheDocument();
    const badges = screen.getAllByText(/⭐ MVP/);
    expect(badges).toHaveLength(1);
    expect(screen.getByText("Pedro").closest("li")?.textContent).toContain("⭐ MVP");
    expect(screen.getByText("Juan").closest("li")?.textContent).not.toContain("⭐ MVP");
    vi.unstubAllGlobals();
  });

  it("no muestra distintivo si el partido no está finalizado", async () => {
    const det = { ...detalle([convocatoria("c2", "j2", "e2", "convocado")]), mvpJugadorId: "j2" };
    vi.stubGlobal("fetch", mockFetch(det));
    renderDetalle();

    expect(await screen.findByText("Pedro")).toBeInTheDocument();
    expect(screen.queryByText(/⭐ MVP/)).not.toBeInTheDocument();
    vi.unstubAllGlobals();
  });

  it("no muestra distintivo si no hay MVP registrado", async () => {
    const det = { ...detalle([convocatoria("c2", "j2", "e2", "convocado")]), estado: "finalizado" as const, mvpJugadorId: null };
    vi.stubGlobal("fetch", mockFetch(det));
    renderDetalle();

    expect(await screen.findByText("Pedro")).toBeInTheDocument();
    expect(screen.queryByText(/⭐ MVP/)).not.toBeInTheDocument();
    vi.unstubAllGlobals();
  });
});

describe("estados de carga y error de nombres", () => {
  beforeEach(() => {
    vi.unstubAllGlobals();
  });

  it("muestra Cargando mientras no llegan los equipos", async () => {
    const base = mockFetch(detalle([convocatoria("c1", "j1", "e1", "convocado")]));
    vi.stubGlobal("fetch", vi.fn(async (url: unknown) => {
      if (String(url).endsWith("/equipos/buscar")) return new Promise<Response>(() => {});
      return base(url);
    }));
    renderDetalle();
    expect(await screen.findByText("Cargando...")).toBeInTheDocument();
    expect(screen.queryByText("Alfa")).not.toBeInTheDocument();
  });

  it("muestra error con Reintentar si falla el listado de jugadores", async () => {
    const base = mockFetch(detalle([convocatoria("c1", "j1", "e1", "convocado")]));
    vi.stubGlobal("fetch", vi.fn(async (url: unknown) => {
      if (String(url).endsWith("/jugadores/buscar")) return new Response("boom", { status: 500 });
      return base(url);
    }));
    renderDetalle();
    expect(await screen.findByText("Reintentar")).toBeInTheDocument();
    expect(screen.queryByText("Convocatoria")).not.toBeInTheDocument();
  });
});
