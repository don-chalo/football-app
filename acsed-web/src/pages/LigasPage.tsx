import { useEffect, useState, type JSX } from "react";
import { Link } from "react-router-dom";
import { services } from "../api/services";
import type { Liga } from "../api/types";
import { Badge, Card, Empty, ErrorMsg, IndicioEnlace, SkeletonFilas, Title } from "../components/ui";

export function LigasPage(): JSX.Element {
  const [data, setData] = useState<Liga[] | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [loading, setLoading] = useState(true);
  const [intento, setIntento] = useState(0);

  useEffect(() => {
    let vivo = true;
    setLoading(true);
    void (async () => {
      try {
        const ligas = await services.ligas.listar();
        // eslint-disable-next-line @typescript-eslint/no-unnecessary-condition -- el cleanup asigna vivo=false tras el await; la regla no cruza la frontera async
        if (!vivo) return;
        setData(ligas);
        setError(null);
      } catch (e) {
        // eslint-disable-next-line @typescript-eslint/no-unnecessary-condition -- idem
        if (!vivo) return;
        setError(e);
      } finally {
        // eslint-disable-next-line @typescript-eslint/no-unnecessary-condition -- idem
        if (vivo) setLoading(false);
      }
    })();
    return () => {
      vivo = false;
    };
  }, [intento]);

  if (loading && !data) return <SkeletonFilas />;
  if (error && !data) return <ErrorMsg error={error} onRetry={() => { setIntento((i) => i + 1); }} />;
  if (!data || data.length === 0) return <Empty texto="Sin ligas todavía." />;
  return (
    <div className="flex flex-col gap-6">
      <Title conVolver={false}>
        <h1 className="text-xl font-bold">Ligas y copas</h1>
      </Title>
      <div className="flex flex-col gap-2">
        {data.map((l) => (
          <Link key={l.id} to={`/ligas/${l.id}`} className="group">
            <Card>
              <div className="flex items-center justify-between min-h-11 gap-2">
                <span className="font-bold">{l.nombre}</span>
                <span className="shrink-0 flex items-end justify-between gap-1 text-right">
                  <Badge>{`${l.formato === "liga" ? "Liga" : "Copa"}${l.idaVuelta ? " ida y vuelta" : ""}`}</Badge>
                  <IndicioEnlace />
                </span>
              </div>
            </Card>
          </Link>
        ))}
      </div>
    </div>
  );
}
