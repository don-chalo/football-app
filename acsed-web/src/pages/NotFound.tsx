import type { JSX } from "react";
import { Link } from "react-router-dom";
import { Card } from "../components/ui";

export function NotFound(): JSX.Element {
  return (
    <Card>
      <h1 className="text-xl font-bold">No encontrado</h1>
      <Link className="underline" to="/">
        Volver al inicio
      </Link>
    </Card>
  );
}
