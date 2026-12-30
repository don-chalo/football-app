import { useEffect, useState, type JSX } from "react";
import { services } from "../api/services";
import type { PartidoDetalle } from "../api/types";
import { enlaceWhatsApp, textoCompartir } from "../utils/compartir";
import { minutoDePartido } from "../hooks/useCronometro";
import { WhatsappIcon } from "./icons/WhatsappIcon";

/** Botón "Compartir" para programado/en juego/finalizado. Estado interno: no re-renderiza al padre. */
export function BotonCompartir({ detalle, mapaEquipos, mapaJugadores }: {
  detalle: PartidoDetalle;
  mapaEquipos: Map<string, string>;
  mapaJugadores: Map<string, string>;
}): JSX.Element | null {
  // Cierre (punto 4): null mientras carga o si falló — el texto a compartir
  // omite la liga en ese caso, en vez de filtrar "…" o "?" al mensaje.
  const [ligaNombre, setLigaNombre] = useState<string | null>(null);
  useEffect(() => {
    let vivo = true;
    services.ligas.obtener(detalle.ligaId).then(
      (l) => { if (vivo) setLigaNombre(l.nombre); },
      () => { if (vivo) setLigaNombre(null); },
    );
    return () => { vivo = false; };
  }, [detalle.ligaId]);

  if (detalle.estado !== "programado" && detalle.estado !== "en_juego" && detalle.estado !== "finalizado") return null;
  const texto = textoCompartir(
    detalle,
    { equipos: mapaEquipos, jugadores: mapaJugadores, liga: ligaNombre },
    window.location.origin,
    detalle.estado === "en_juego" ? minutoDePartido(detalle, Date.now()) : null,
  );
  if (texto === null) return null;
  return (
    <a
      href={enlaceWhatsApp(texto)}
      target="_blank"
      rel="noreferrer"
      aria-label="Compartir"
      title="Compartir"
      className="min-h-10 shrink-0 flex items-center justify-center gap-2 rounded-b-full rounded-t-full bg-cancha-600 px-4 text-sm font-medium text-white"
    >
      <WhatsappIcon className="h-5 w-5" />
      <span>Compartir</span>
    </a>
  );
}
