import type { JSX } from "react";
import { Badge } from "./ui";

/**
 * Distintivo "★ MVP" reutilizable. Renderiza nada si `visible` es false.
 * Usado en la card de convocatoria del detalle del partido y en la carga en vivo.
 * Marca especial con el mismo sistema que el resto: <Badge> (misma forma/tamaño),
 * solo cambia el tono según el significado.
 */
export function MVPIndicator(): JSX.Element | null {
  // ★ (U+2605) es un glifo de texto: hereda text-cancha-950 y contrasta
  // sobre el amarillo energia-400. ⭐ (emoji) siempre es amarillo y se pierde.
  return <Badge tono="energia">★ MVP</Badge>;
}
