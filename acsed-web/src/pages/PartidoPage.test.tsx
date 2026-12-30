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
    // Alfa/Beta también están en el h1 (spans propios tras el punto 5):
    // se busca el subtítulo de la columna de convocatoria (heading h3).
    expect(screen.getByRole("heading", { level: 3, name: "Alfa" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 3, name: "Beta" })).toBeInTheDocument();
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
    expect(screen.getByText("Ausente")).toBeInTheDocument();
    expect(screen.getByText("Luis").closest("li")?.className).toContain("text-stone-600");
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

describe("compartir", () => {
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

    const btn = await screen.findByRole("link", { name: "Compartir" });
    const href = btn.getAttribute("href") ?? "";
    expect(href.startsWith("https://wa.me/?text=")).toBe(true);
    expect(href).toContain(encodeURIComponent("ALFA 2 - 1 BETA"));
    expect(btn.getAttribute("target")).toBe("_blank");
    expect(btn.querySelector("svg")).not.toBeNull();
    // Fecha + compartir comparten la fila secundaria (justify-start,
    // sin fila propia de ancho completo con justify-end): el botón
    // queda pegado a la fecha, con el vacío a la derecha. La
    // separación información/acción se mantiene por Similitud y
    // Figura-Fondo (pill relleno vs texto neutro) y el gap-x-4 fijo,
    // no por extremos opuestos ni por un bloque aparte.
    const filaSecundaria = btn.closest("div.flex.flex-wrap.justify-start");
    expect(filaSecundaria).not.toBeNull();
    expect(filaSecundaria?.textContent).toContain("Fecha de juego:");
    expect(filaSecundaria?.className).toContain("gap-x-4");
    // Pero no está en el grupo del marcador (gap-1): penales/marcador
    // siguen separados de la fila secundaria.
    expect(btn.closest("div.flex.flex-col.gap-1")).toBeNull();
    vi.unstubAllGlobals();
  });

  it("penales junto al marcador y fecha separada (proximidad)", async () => {
    const det = { ...finalizado(), penalesLocal: 4, penalesVisita: 2 };
    vi.stubGlobal("fetch", mockFetch(det));
    renderDetalle();

    const penales = await screen.findByText("Penales: 4-2");
    // Mismo grupo estrecho (gap-1) que el marcador: los penales son parte del resultado.
    // (Estructural, no textContent: este concatena h1 + Badge + penales sin separadores.)
    const titulo = screen.getByRole("heading", { level: 1 });
    // Similitud: los equipos se muestran igual que en la convocatoria (sin mayúsculas).
    expect(titulo.textContent).toContain("Alfa");
    expect(titulo.textContent).toContain("Beta");
    const grupoMarcador = titulo.closest("div.flex.flex-col.gap-1");
    expect(grupoMarcador).not.toBeNull();
    expect(grupoMarcador?.contains(penales)).toBe(true);
    expect(grupoMarcador?.textContent).not.toContain("Fecha de juego:");
    // La fecha es información aparte: no está en el grupo del marcador
    // (sí comparte la fila secundaria con el botón, separada de este
    // por gap-x-4 y por el pill relleno vs texto neutro).
    expect(screen.getByText("Fecha de juego:").closest("div.flex.flex-col.gap-1")).toBeNull();
    vi.unstubAllGlobals();
  });

  it("cierre: botón con texto visible y nombres desconocidos nombrados en palabras", async () => {
    const base = mockFetch(finalizado());
    vi.stubGlobal("fetch", vi.fn(async (url: unknown) => {
      // e2/j2 no vienen en los catálogos: cargaron, pero el dato falta.
      if (String(url).endsWith("/equipos/buscar")) return new Response(JSON.stringify([{ id: "e1", nombre: "Alfa" }]), { status: 200 });
      if (String(url).endsWith("/jugadores/buscar")) return new Response(JSON.stringify([{ id: "j1", nombre: "Juan" }]), { status: 200 });
      return base(url);
    }));
    renderDetalle();

    const btn = await screen.findByRole("link", { name: "Compartir" });
    // Cierre: el botón se entiende sin reconocer el logo.
    expect(btn.textContent).toContain("Compartir");
    expect(btn.querySelector("svg")).not.toBeNull();
    // Cierre: dato ausente nombrado en palabras, sin "?" suelto en la página.
    // El título concatena equipos y marcador en varios nodos: se chequea textContent.
    expect(await screen.findByRole("heading", { level: 1 })).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 1 }).textContent).toContain("Equipo sin nombre");
    expect(screen.getAllByText("Jugador sin nombre").length).toBeGreaterThan(0);
    expect(document.body.textContent).not.toContain("?");
    // Y tampoco en el mensaje a compartir.
    const href = btn.getAttribute("href") ?? "";
    expect(href).toContain(encodeURIComponent("EQUIPO SIN NOMBRE"));
    expect(href).toContain(encodeURIComponent("Jugador sin nombre"));
    expect(href).not.toContain("%3F"); // "?" codificado
    expect(href).not.toContain("%E2%80%A6"); // "…" codificado
    vi.unstubAllGlobals();
  });

  it("cierre: si la liga no carga, el enlace no filtra \"…\" ni \"?\"", async () => {
    const base = mockFetch(finalizado());
    vi.stubGlobal("fetch", vi.fn(async (url: unknown) => {
      if (String(url).endsWith("/ligas/l1")) return new Response("boom", { status: 500 });
      return base(url);
    }));
    renderDetalle();

    const btn = await screen.findByRole("link", { name: "Compartir" });
    const href = btn.getAttribute("href") ?? "";
    expect(href).toContain(encodeURIComponent("ALFA 2 - 1 BETA"));
    expect(href).not.toContain("%3F");
    expect(href).not.toContain("%E2%80%A6");
    expect(href).not.toContain(encodeURIComponent("Apertura"));
    vi.unstubAllGlobals();
  });

  it("en juego muestra el botón con header EN VIVO", async () => {
    vi.stubGlobal("fetch", mockFetch(detalle([])));
    renderDetalle();

    const btn = await screen.findByRole("link", { name: "Compartir" });
    expect(btn.getAttribute("href") ?? "").toContain(encodeURIComponent("EN VIVO"));
    vi.unstubAllGlobals();
  });

  it("en programado con convocados el enlace incluye las alineaciones (HU-CMP-01)", async () => {
    const prog = detalle([convocatoria("c1", "j1", "e1", "convocado"), convocatoria("c2", "j2", "e2", "convocado")]);
    prog.estado = "programado";
    vi.stubGlobal("fetch", mockFetch(prog));
    renderDetalle();

    const btn = await screen.findByRole("link", { name: "Compartir" });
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

    const btnSin = await screen.findByRole("link", { name: "Compartir" });
    expect(btnSin.getAttribute("href") ?? "").toContain(encodeURIComponent("Sin alineación"));
    vi.unstubAllGlobals();
    cleanup();
  });

  it("en programado muestra el botón con vs y en suspendido no", async () => {
    const prog = detalle([]);
    prog.estado = "programado";
    vi.stubGlobal("fetch", mockFetch(prog));
    renderDetalle();

    const btn = await screen.findByRole("link", { name: "Compartir" });
    expect(btn.getAttribute("href") ?? "").toContain(encodeURIComponent("ALFA vs BETA"));
    vi.unstubAllGlobals();
    cleanup();

    const susp = detalle([]);
    susp.estado = "suspendido";
    vi.stubGlobal("fetch", mockFetch(susp));
    renderDetalle();

    expect(await screen.findByText("Cronología")).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Compartir" })).not.toBeInTheDocument();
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

  it("muestra ★ MVP junto al jugador MVP en partido finalizado", async () => {
    const det = { ...detalle([convocatoria("c1", "j1", "e1", "convocado"), convocatoria("c2", "j2", "e2", "convocado")]), estado: "finalizado" as const, mvpJugadorId: "j2" };
    vi.stubGlobal("fetch", mockFetch(det));
    renderDetalle();

    expect(await screen.findByText("Pedro")).toBeInTheDocument();
    const badges = screen.getAllByText(/★ MVP/);
    expect(badges).toHaveLength(1);
    expect(screen.getByText("Pedro").closest("li")?.textContent).toContain("★ MVP");
    expect(screen.getByText("Juan").closest("li")?.textContent).not.toContain("★ MVP");
    vi.unstubAllGlobals();
  });

  it("no muestra distintivo si el partido no está finalizado", async () => {
    const det = { ...detalle([convocatoria("c2", "j2", "e2", "convocado")]), mvpJugadorId: "j2" };
    vi.stubGlobal("fetch", mockFetch(det));
    renderDetalle();

    expect(await screen.findByText("Pedro")).toBeInTheDocument();
    expect(screen.queryByText(/★ MVP/)).not.toBeInTheDocument();
    vi.unstubAllGlobals();
  });

  it("no muestra distintivo si no hay MVP registrado", async () => {
    const det = { ...detalle([convocatoria("c2", "j2", "e2", "convocado")]), estado: "finalizado" as const, mvpJugadorId: null };
    vi.stubGlobal("fetch", mockFetch(det));
    renderDetalle();

    expect(await screen.findByText("Pedro")).toBeInTheDocument();
    expect(screen.queryByText(/★ MVP/)).not.toBeInTheDocument();
    vi.unstubAllGlobals();
  });
});

describe("similitud (punto 2)", () => {
  beforeEach(() => {
    vi.unstubAllGlobals();
  });

  it("escala tipografica, equipos con un solo tratamiento y marcas con un solo sistema", async () => {
    const det = {
      ...detalle([
        convocatoria("c1", "j1", "e1", "convocado"),
        convocatoria("c2", "j2", "e2", "convocado"),
        convocatoria("c3", "j3", "e1", "ausente"),
      ]),
      estado: "finalizado" as const,
      mvpJugadorId: "j2",
      marcador: { local: 2, visita: 1 },
      eventos: [
        { id: "e1", partidoId: "p1", jugadorId: "j1", equipoId: "e1", tipo: "gol" as const, minuto: 23, createdBy: null, createdAt: null },
        { id: "e2", partidoId: "p1", jugadorId: "j2", equipoId: "e2", tipo: "autogol" as const, minuto: 67, createdBy: null, createdAt: null },
      ],
    };
    vi.stubGlobal("fetch", mockFetch(det));
    renderDetalle();

    await screen.findByText("Convocatoria");
    // Escala: titulo > seccion > subtitulo, sin negritas iguales en los tres niveles.
    // Figura-Fondo: el marcador (span dentro del h1) es la figura; los
    // nombres de los equipos son fondo. El h1 ya no concentra el peso.
    expect(screen.getByRole("heading", { level: 1 }).className).not.toContain("font-bold");
    // Spans del h1: [equipo local, marcador, equipo visita].
    const spans = screen.getByRole("heading", { level: 1 }).querySelectorAll("span");
    expect(spans[0]?.className).toContain("font-medium");
    expect(spans[1]?.className).toContain("text-4xl");
    expect(spans[1]?.className).toContain("font-bold");
    expect(spans[1]?.textContent).toContain("2 - 1");
    expect(spans[2]?.className).toContain("font-medium");
    expect(screen.getByRole("heading", { level: 1 }).textContent).toContain("Alfa 2 - 1 Beta");
    for (const nombre of ["Convocatoria", "Goleadores", "Cronología"]) {
      const h = screen.getByRole("heading", { level: 2, name: nombre });
      expect(h.className).toContain("text-base");
      expect(h.className).toContain("font-semibold");
      expect(h.className).not.toContain("font-bold");
    }
    for (const nombre of ["Alfa", "Beta", "Autogoles"]) {
      const h = screen.getByRole("heading", { level: 3, name: nombre });
      expect(h.className).toContain("text-sm");
      expect(h.className).toContain("font-semibold");
    }
    // Un solo tratamiento de equipos: el titulo no usa mayusculas.
    expect(screen.getByRole("heading", { level: 1 }).textContent).not.toContain("ALFA");
    // Goleadores y autogoles: listas hermanas con el mismo comportamiento (list-inside).
    const ordenadas = document.querySelectorAll("ol");
    expect(ordenadas).toHaveLength(2);
    expect(ordenadas[0]?.className).toBe(ordenadas[1]?.className);
    expect(ordenadas[0]?.className).toContain("list-inside");
    // Un solo sistema de marcas especiales: Ausente y MVP son el mismo <Badge>
    // (misma forma/tamaño, distinto tono segun significado).
    const marcaAusente = screen.getByText("Ausente");
    const marcaMVP = screen.getByText(/★ MVP/);
    for (const marca of [marcaAusente, marcaMVP]) {
      expect(marca.className).toContain("inline-block text-xs px-2 py-1 rounded-full");
    }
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
    expect(await screen.findByText("Cargando nombres de equipos y jugadores…")).toBeInTheDocument();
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
