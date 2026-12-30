import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { InicioPage } from "./InicioPage";
import type { PartidoListado } from "../api/partidos";
import { formatoHora } from "../utils/fecha";

const base = {
  ligaId: "l1",
  localId: "e1",
  visitaId: "e2",
  fase: "fecha 1",
  idaDe: null,
  penalesLocal: null,
  penalesVisita: null,
  clasificadoId: null,
  inicioEn: null,
  pausaDesde: null,
  pausaAcumSeg: 0,
  finEn: null,
  createdBy: null,
  createdAt: null,
};

function partido(over: Partial<PartidoListado>): PartidoListado {
  return {
    ...base,
    id: "p1",
    fecha: "2026-03-01T15:00:00Z",
    estado: "programado",
    marcador: { local: 0, visita: 0 },
    ...over,
  } as PartidoListado;
}

function mockFetch(partidos: PartidoListado[]) {
  return vi.fn(async (url: unknown): Promise<Response> => {
    const u = String(url);
    if (u.endsWith("/ligas")) {
      return new Response(JSON.stringify([{ id: "l1", nombre: "Apertura", formato: "liga", idaVuelta: false }]), { status: 200 });
    }
    if (u.includes("/partidos?ligaId=l1")) {
      return new Response(JSON.stringify(partidos), { status: 200 });
    }
    if (u.endsWith("/equipos")) {
      return new Response(JSON.stringify([{ id: "e1", nombre: "Alfa" }, { id: "e2", nombre: "Beta" }]), { status: 200 });
    }
    return new Response("[]", { status: 200 });
  });
}

function renderInicio() {
  render(
    <MemoryRouter initialEntries={["/"]}>
      <Routes>
        <Route path="/" element={<InicioPage />} />
      </Routes>
    </MemoryRouter>,
  );
}

describe("InicioPage", () => {
  beforeEach(() => {
    vi.unstubAllGlobals();
  });

  it("muestra partidos en juego y próximos con su liga", async () => {
    vi.stubGlobal("fetch", mockFetch([
      partido({ id: "p1", estado: "en_juego", marcador: { local: 2, visita: 1 }, inicioEn: new Date(Date.now() - 63 * 60_000).toISOString() }),
      partido({ id: "p2", estado: "programado", fecha: "2026-04-01T15:00:00Z" }),
    ]));
    renderInicio();

    expect(await screen.findByText("Actividad")).toBeInTheDocument();
    expect(await screen.findByText("En juego ahora")).toBeInTheDocument();
    expect(await screen.findByText("Próximos partidos")).toBeInTheDocument();
    // PartidoCard muestra nombres y goles en elementos separados
    expect(screen.getAllByText("Alfa")).toHaveLength(2);
    expect(screen.getAllByText("Beta")).toHaveLength(2);
    expect(screen.getByText("2")).toBeInTheDocument();
    expect(screen.getByText("1")).toBeInTheDocument();
    // Liga visible en la línea secundaria de cada tarjeta
    expect(screen.getAllByText(/Apertura/)).toHaveLength(2);
    // Acceso a la ficha
    const enlaces = screen.getAllByRole("link");
    expect(enlaces.some((a) => a.getAttribute("href") === "/partidos/p1")).toBe(true);
    expect(enlaces.some((a) => a.getAttribute("href") === "/partidos/p2")).toBe(true);
    vi.unstubAllGlobals();
  });

  it("próximos agrupados por día con insignias humanizadas e indicio de enlace", async () => {
    vi.stubGlobal("fetch", mockFetch([
      partido({ id: "p1", estado: "programado", fecha: "2026-04-02T15:00:00Z" }),
      partido({ id: "p2", estado: "programado", fecha: "2026-04-01T15:00:00Z" }),
      partido({ id: "p3", estado: "en_juego", inicioEn: new Date(Date.now() - 60_000).toISOString() }),
    ]));
    renderInicio();

    expect(await screen.findByText("Próximos partidos")).toBeInTheDocument();
    // Encabezados de día como h3, ordenados cronológicamente (1 de abril antes que 2)
    const h3 = screen.getAllByRole("heading", { level: 3 });
    expect(h3).toHaveLength(2);
    expect(h3[0]).toHaveTextContent("1 de abril");
    expect(h3[1]).toHaveTextContent("2 de abril");
    // Insignias con textos legibles y consistentes, sin estado crudo
    expect(screen.getAllByText("Programado")).toHaveLength(2);
    expect(screen.getByText("En juego")).toBeInTheDocument();
    expect(screen.queryByText("programado")).not.toBeInTheDocument();
    expect(screen.queryByText("en_juego")).not.toBeInTheDocument();
    // La fecha completa no se duplica: en próximos solo se ve la hora
    expect(screen.queryByText(/2026-04-0[12]/)).not.toBeInTheDocument();
    expect(screen.getAllByText(new RegExp(formatoHora("2026-04-01T15:00:00Z").replace(":", ":")))).toHaveLength(2);
    // Indicio de enlace visible siempre en cada tarjeta enlazada
    expect(document.querySelectorAll("a svg[aria-hidden='true']")).toHaveLength(3);
    vi.unstubAllGlobals();
  });

  it("omite secciones vacías y excluye finalizados y suspendidos", async () => {
    vi.stubGlobal("fetch", mockFetch([
      partido({ id: "p1", estado: "finalizado", marcador: { local: 1, visita: 1 } }),
      partido({ id: "p2", estado: "suspendido" }),
    ]));
    renderInicio();

    expect(await screen.findByText("No hay partidos en juego ni próximos por el momento.")).toBeInTheDocument();
    expect(screen.queryByText("En juego ahora")).not.toBeInTheDocument();
    expect(screen.queryByText("Próximos partidos")).not.toBeInTheDocument();
    vi.unstubAllGlobals();
  });

  it("muestra mensaje y enlace a ligas cuando no hay actividad", async () => {
    vi.stubGlobal("fetch", mockFetch([]));
    renderInicio();

    expect(await screen.findByText("No hay partidos en juego ni próximos por el momento.")).toBeInTheDocument();
    const enlace = screen.getByRole("link", { name: "Ver ligas" });
    expect(enlace.getAttribute("href")).toBe("/ligas");
    vi.unstubAllGlobals();
  });

  it("muestra error con reintento y carga la página si la recarga es exitosa", async () => {
    const user = userEvent.setup();
    let intentosLigas = 0;
    vi.stubGlobal("fetch", vi.fn(async (url: unknown): Promise<Response> => {
      const u = String(url);
      if (u.endsWith("/ligas")) {
        intentosLigas += 1;
        if (intentosLigas === 1) return new Response("boom", { status: 500 });
        return new Response(JSON.stringify([{ id: "l1", nombre: "Apertura", formato: "liga", idaVuelta: false }]), { status: 200 });
      }
      if (u.includes("/partidos?ligaId=l1")) {
        return new Response(JSON.stringify([partido({ id: "p1", estado: "programado" })]), { status: 200 });
      }
      if (u.endsWith("/equipos")) {
        return new Response(JSON.stringify([{ id: "e1", nombre: "Alfa" }, { id: "e2", nombre: "Beta" }]), { status: 200 });
      }
      return new Response("[]", { status: 200 });
    }));
    renderInicio();

    expect(await screen.findByText("Reintentar")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Reintentar" }));
    expect(await screen.findByText("Próximos partidos")).toBeInTheDocument();
    expect(screen.getAllByText("Alfa")).toHaveLength(1);
    vi.unstubAllGlobals();
  });
});
