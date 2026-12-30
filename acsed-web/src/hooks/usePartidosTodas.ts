import { useEffect, useState } from "react";
import { services } from "../api/services";
import type { Liga } from "../api/types";
import type { PartidoListado } from "../api/partidos";

/** Partidos de todas las ligas; se recarga cuando cambia la lista de ligas. */
export function usePartidosTodas(ligas: Liga[] | null): PartidoListado[] {
  const [partidos, setPartidos] = useState<PartidoListado[]>([]);
  useEffect(() => {
    if (!ligas || ligas.length === 0) {
      setPartidos([]);
      return;
    }
    let vivo = true;
    void (async () => {
      const rs = await Promise.allSettled(ligas.map((l) => services.partidos.porLiga(l.id)));
      // eslint-disable-next-line @typescript-eslint/no-unnecessary-condition -- el cleanup asigna vivo=false tras el await; la regla no cruza la frontera async
      if (vivo) setPartidos(rs.flatMap((r) => (r.status === "fulfilled" ? r.value : [])));
    })();
    return () => {
      vivo = false;
    };
  }, [ligas]);
  return partidos;
}
