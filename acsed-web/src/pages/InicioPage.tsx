import type { JSX } from "react";
import { Link } from "react-router-dom";
import { services } from "../api/services";
import { PartidoCard } from "../components/PartidoCard";
import { Empty, ErrorMsg, SkeletonFilas, Title } from "../components/ui";

function claveDiaLocal(iso: string): string {
  const f = new Date(iso);
  return `${String(f.getFullYear())}-${String(f.getMonth() + 1).padStart(2, "0")}-${String(f.getDate()).padStart(2, "0")}`;
}

function etiquetaDia(clave: string): string {
  const partes = clave.split("-").map(Number);
  const anio = partes[0] ?? 0;
  const mes = partes[1] ?? 1;
  const dia = partes[2] ?? 1;
  return new Date(anio, mes - 1, dia).toLocaleDateString("es", { weekday: "long", day: "numeric", month: "long" });
}
import { useMapaEquipos } from "../hooks/useNombres";
import { usePartidosTodas } from "../hooks/usePartidosTodas";
import { usePolling } from "../hooks/usePolling";

export function InicioPage(): JSX.Element {
  const { data, error, loading, refresh } = usePolling(() => services.ligas.listar(), 30_000);
  const mapaEquipos = useMapaEquipos();
  const todos = usePartidosTodas(data);
  if (loading && !data) return <SkeletonFilas />;
  if (error && !data) return <ErrorMsg error={error} onRetry={refresh} />;
  const nombresLigas = new Map((data ?? []).map((l) => [l.id, l.nombre]));
  const enJuego = todos
    .filter((p) => p.estado === "en_juego")
    .sort((a, b) => (b.inicioEn ?? b.fecha).localeCompare(a.inicioEn ?? a.fecha));
  const proximos = todos
    .filter((p) => p.estado === "programado")
    .sort((a, b) => a.fecha.localeCompare(b.fecha));
  return (
    <div className="flex flex-col gap-6">
      <Title conVolver={false}>
        <h1 className="text-xl font-bold">Actividad</h1>
      </Title>
      {enJuego.length === 0 && proximos.length === 0 ? (
        <Empty texto="No hay partidos en juego ni próximos por el momento." />
      ) : null}
      {enJuego.length === 0 && proximos.length === 0 ? (
        <Link className="inline-block underline min-h-11" to="/ligas">
          Ver ligas
        </Link>
      ) : null}
      {enJuego.length > 0 ? (
        <div className="flex flex-col gap-2">
          <h2 className="font-bold flex items-center gap-2">
            <span className="inline-block w-2 h-2 rounded-full bg-energia-400 animate-pulse" aria-hidden="true" />
            En juego ahora
          </h2>
          {enJuego.map((p) => (
            <Link key={p.id} to={`/partidos/${p.id}`} className="group">
              <PartidoCard {...p} mapaEquipos={mapaEquipos} ligaNombre={nombresLigas.get(p.ligaId)} />
            </Link>
          ))}
        </div>
      ) : null}
      {proximos.length > 0 ? (
        <div className="flex flex-col gap-4">
          <h2 className="font-bold">Próximos partidos</h2>
          {Object.entries(
            proximos.reduce<Record<string, typeof proximos>>((acc, p) => {
              const clave = claveDiaLocal(p.fecha);
              (acc[clave] ??= []).push(p);
              return acc;
            }, {}),
          )
            .sort(([a], [b]) => a.localeCompare(b))
            .map(([clave, grupo]) => (
              <div key={clave} className="flex flex-col gap-2">
                <h3 className="font-bold capitalize">{etiquetaDia(clave)}</h3>
                {grupo.map((p) => (
                  <Link key={p.id} to={`/partidos/${p.id}`} className="group">
                    <PartidoCard {...p} mapaEquipos={mapaEquipos} ligaNombre={nombresLigas.get(p.ligaId)} soloHora />
                  </Link>
                ))}
              </div>
            ))}
        </div>
      ) : null}
    </div>
  );
}
