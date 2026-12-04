import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { SessionProvider, useSession } from "../auth/Session";
import type { JSX } from "react";
import { GestionPage } from "./GestionPage";

function LigasProbe(): JSX.Element {
  const { misLigas } = useSession();
  return <span data-testid="ligas">{misLigas.join(",")}</span>;
}

describe("HU-POS-01: editar jugador con posiciones", () => {
  beforeEach(() => {
    localStorage.clear();
    localStorage.setItem("acsed.token", "t");
    localStorage.setItem("acsed.user", JSON.stringify({ id: "1", username: "plan", role: "admin_partidos" }));
    localStorage.setItem("acsed.misLigas", JSON.stringify(["l1"]));
    vi.unstubAllGlobals();
  });

  function mockFetch(): { llamadas: Array<{ metodo: string; url: string; body: unknown }> } {
    const llamadas: Array<{ metodo: string; url: string; body: unknown }> = [];
    let actualizado = false;
    vi.stubGlobal("fetch", vi.fn(async (url: unknown, init?: RequestInit): Promise<Response> => {
      const u = String(url);
      const metodo = init?.method ?? "GET";
      llamadas.push({ metodo, url: u, body: init?.body ? JSON.parse(String(init.body)) : undefined });
      if (metodo === "PUT" && u.endsWith("/jugadores/j1")) {
        actualizado = true;
        return new Response(JSON.stringify({ id: "j1", nombre: "Juan Carlos", posiciones: [{ posicion: "delantero", evaluacion: 7 }, { posicion: "defensa", evaluacion: 8 }] }), { status: 200 });
      }
      if (u.endsWith("/jugadores")) {
        const jugadores = actualizado
          ? [{ id: "j1", nombre: "Juan Carlos", posiciones: [{ posicion: "delantero", evaluacion: 7 }, { posicion: "defensa", evaluacion: 8 }] }, { id: "j2", nombre: "Pedro", posiciones: [] }]
          : [{ id: "j1", nombre: "Juan", posiciones: [{ posicion: "defensa", evaluacion: 8 }] }, { id: "j2", nombre: "Pedro", posiciones: [] }];
        return new Response(JSON.stringify(jugadores), { status: 200 });
      }
      return new Response("[]", { status: 200 });
    }));
    return { llamadas };
  }

  it("muestra badges ordenados y Sin posiciones, edita nombre y posiciones y guarda", async () => {
    const user = userEvent.setup();
    const { llamadas } = mockFetch();
    render(<MemoryRouter><SessionProvider><GestionPage /></SessionProvider></MemoryRouter>);
    await user.click(await screen.findByText("Jugadores"));
    expect(await screen.findByText("DEF 8")).toBeInTheDocument();
    expect(screen.getByText("Sin posiciones")).toBeInTheDocument();
    await user.click(screen.getByLabelText("Editar Juan"));
    expect(await screen.findByText("Editar jugador")).toBeInTheDocument();
    // Defensa precargada y deshabilitada? seleccionada: evaluación habilitada con 8
    expect(screen.getByLabelText("Evaluación de Defensa")).toHaveValue("8");
    await user.click(screen.getByLabelText("Delantero"));
    await user.type(screen.getByLabelText("Evaluación de Delantero"), "7");
    const nombreInput = screen.getByLabelText("Nombre");
    await user.clear(nombreInput);
    await user.type(nombreInput, "Juan Carlos");
    await user.click(screen.getByText("Guardar"));
    await waitFor(() => expect(llamadas.some((l) => l.metodo === "PUT")).toBe(true));
    const put = llamadas.find((l) => l.metodo === "PUT")!;
    expect(put.body).toEqual({ nombre: "Juan Carlos", posiciones: [{ posicion: "delantero", evaluacion: 7 }, { posicion: "defensa", evaluacion: 8 }] });
    await waitFor(() => expect(screen.queryByText("Editar jugador")).not.toBeInTheDocument());
    expect(await screen.findByText("DEL 7")).toBeInTheDocument();
    vi.unstubAllGlobals();
  });

  it("validaciones: sin posiciones y evaluación inválida no guardan", async () => {
    const user = userEvent.setup();
    const { llamadas } = mockFetch();
    render(<MemoryRouter><SessionProvider><GestionPage /></SessionProvider></MemoryRouter>);
    await user.click(await screen.findByText("Jugadores"));
    await user.click(await screen.findByLabelText("Editar Juan"));
    await user.click(screen.getByLabelText("Defensa"));
    await user.click(screen.getByText("Guardar"));
    expect(await screen.findByText("El jugador debe tener al menos una posición.")).toBeInTheDocument();
    expect(llamadas.some((l) => l.metodo === "PUT")).toBe(false);
    await user.click(screen.getByLabelText("Defensa"));
    await user.type(screen.getByLabelText("Evaluación de Defensa"), "7.5");
    await user.click(screen.getByText("Guardar"));
    expect(await screen.findByText("La evaluación de Defensa debe ser un número entero entre 1 y 10.")).toBeInTheDocument();
    expect(llamadas.some((l) => l.metodo === "PUT")).toBe(false);
    vi.unstubAllGlobals();
  });
});

describe("misLigas tras crear liga", () => {
  beforeEach(() => {
    localStorage.clear();
    localStorage.setItem("acsed.token", "t");
    localStorage.setItem("acsed.user", JSON.stringify({ id: "1", username: "plan", role: "admin_partidos" }));
    localStorage.setItem("acsed.misLigas", JSON.stringify(["l1"]));
    vi.unstubAllGlobals();
  });

  it("crear liga la agrega a la sesion y persiste", async () => {
    const user = userEvent.setup();
    const fetchMock = vi.fn(async (url: unknown, init?: RequestInit): Promise<Response> => {
      const u = String(url);
      if ((init?.method ?? "GET") === "POST" && u.endsWith("/ligas")) {
        return new Response(JSON.stringify({ id: "l9", nombre: "Nueva", formato: "liga", idaVuelta: false }), { status: 201 });
      }
      if (u.endsWith("/ligas")) {
        return new Response(JSON.stringify([{ id: "l1", nombre: "Vieja", formato: "liga", idaVuelta: false }]), { status: 200 });
      }
      return new Response("[]", { status: 200 });
    });
    vi.stubGlobal("fetch", fetchMock);
    render(
      <MemoryRouter>
        <SessionProvider>
          <GestionPage />
          <LigasProbe />
        </SessionProvider>
      </MemoryRouter>,
    );

    await user.type(await screen.findByLabelText("Nombre de liga"), "Nueva");
    await user.click(screen.getByText("Crear"));

    await waitFor(() => expect(screen.getByTestId("ligas")).toHaveTextContent("l1,l9"));
    expect(localStorage.getItem("acsed.misLigas")).toBe('["l1","l9"]');
    vi.unstubAllGlobals();
  });
});
