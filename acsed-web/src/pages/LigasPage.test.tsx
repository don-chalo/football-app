import { render, screen, act } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LigasPage } from "./LigasPage";

const ligas = [
  { id: "l1", nombre: "Apertura", formato: "liga", idaVuelta: false },
  { id: "l2", nombre: "Clausura", formato: "liga", idaVuelta: true },
  { id: "l3", nombre: "Copa Sur", formato: "copa", idaVuelta: true },
  { id: "l4", nombre: "Copa Norte", formato: "copa", idaVuelta: false },
];

function mockFetch(handler?: (llamada: number) => Response) {
  const fetchMock = vi.fn(async (_url: unknown): Promise<Response> => {
    const n = fetchMock.mock.calls.length;
    if (handler) return handler(n);
    return new Response(JSON.stringify(ligas), { status: 200 });
  });
  return fetchMock;
}

function renderPage() {
  render(
    <MemoryRouter initialEntries={["/ligas"]}>
      <Routes>
        <Route path="/ligas" element={<LigasPage />} />
        <Route path="/ligas/:id" element={<div>Detalle de liga</div>} />
      </Routes>
    </MemoryRouter>,
  );
}

describe("directorio de ligas", () => {
  beforeEach(() => {
    vi.unstubAllGlobals();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("muestra solo la lista de ligas y copas, con nombre y tipo de disputa", async () => {
    const fetchMock = mockFetch();
    vi.stubGlobal("fetch", fetchMock);
    renderPage();

    expect(await screen.findByText("Apertura")).toBeInTheDocument();
    expect(screen.getByText("Liga")).toBeInTheDocument();
    expect(screen.getByText("Liga ida y vuelta")).toBeInTheDocument();
    expect(screen.getByText("Copa ida y vuelta")).toBeInTheDocument();
    expect(screen.queryByText("Liga ida/vuelta")).not.toBeInTheDocument();
    expect(screen.queryByText("Copa ida+vuelta")).not.toBeInTheDocument();
    // Indicio de enlace visible siempre en cada tarjeta
    expect(screen.getAllByRole("link")).toHaveLength(4);
    expect(document.querySelectorAll("a svg[aria-hidden='true']")).toHaveLength(4);
    expect(screen.getByText("Copa")).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Ligas y copas");
    expect(screen.queryByText("En juego ahora")).not.toBeInTheDocument();
    expect(screen.queryByText("Próximos partidos")).not.toBeInTheDocument();
    // Sin pedir partidos ni equipos: solo el directorio.
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(String(fetchMock.mock.calls[0]?.[0])).toMatch(/\/ligas$/);
    // Cada liga enlaza a su detalle.
    expect(screen.getByText("Apertura").closest("a")).toHaveAttribute("href", "/ligas/l1");
    vi.unstubAllGlobals();
  });

  it("sin ligas muestra el mensaje «Sin ligas todavía.»", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (): Promise<Response> => new Response("[]", { status: 200 })),
    );
    renderPage();

    expect(await screen.findByText("Sin ligas todavía.")).toBeInTheDocument();
    vi.unstubAllGlobals();
  });

  it("no actualiza la lista por sí misma al pasar el tiempo", async () => {
    vi.useFakeTimers();
    const fetchMock = mockFetch();
    vi.stubGlobal("fetch", fetchMock);
    renderPage();

    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(screen.getByText("Apertura")).toBeInTheDocument();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(120_000);
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    vi.unstubAllGlobals();
  });

  it("error con reintento: vuelve a solicitar la lista y la muestra si carga", async () => {
    const user = userEvent.setup();
    const fetchMock = mockFetch((n) =>
      n === 1
        ? new Response("Error", { status: 500 })
        : new Response(JSON.stringify(ligas), { status: 200 }),
    );
    vi.stubGlobal("fetch", fetchMock);
    renderPage();

    await user.click(await screen.findByRole("button", { name: "Reintentar" }));
    expect(await screen.findByText("Apertura")).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledTimes(2);
    vi.unstubAllGlobals();
  });

  it("al tocar una liga se abre su detalle", async () => {
    const user = userEvent.setup();
    vi.stubGlobal("fetch", mockFetch());
    renderPage();

    await user.click(await screen.findByText("Apertura"));
    expect(await screen.findByText("Detalle de liga")).toBeInTheDocument();
    vi.unstubAllGlobals();
  });
});

describe("navegacion por teclado", () => {
  it("tab alcanza los links principales", async () => {
    const user = userEvent.setup();
    vi.stubGlobal("fetch", mockFetch());
    renderPage();

    expect(await screen.findByText("Apertura")).toBeInTheDocument();
    await user.tab();
    expect(document.activeElement?.tagName).toBe("A");
    vi.unstubAllGlobals();
  });
});
