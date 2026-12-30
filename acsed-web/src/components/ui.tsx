import type { ButtonHTMLAttributes, InputHTMLAttributes, JSX, ReactNode } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { mensajeError } from "../api/client";
import { CaretLeftIcon, ChevronRightIcon, Cross1Icon } from "@radix-ui/react-icons";

export function Button(props: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: "primary" | "ghost" | "danger" }): JSX.Element {
  const { variant = "primary", className = "", ...rest } = props;
  const base =
    "min-h-11 px-4 rounded-lg font-medium disabled:opacity-50 active:scale-[0.98] transition flex items-center justify-center gap-2";
  const styles =
    variant === "primary"
      ? "bg-cancha-600 text-white"
      : variant === "danger"
        ? "bg-red-700 text-white"
        : "bg-transparent text-cancha-800";
  return <button className={`${base} ${styles} ${className}`} {...rest} />;
}

export function Input(props: InputHTMLAttributes<HTMLInputElement>): JSX.Element {
  const { className = "", ...rest } = props;
  return <input className={`min-h-11 w-full px-3 rounded-lg border border-cancha-950/20 bg-white ${className}`} {...rest} />;
}

export function Card({ children, className = "" }: { children: ReactNode; className?: string }): JSX.Element {
  return <div className={`bg-white rounded-xl border border-cancha-950/10 p-4 ${className}`}>{children}</div>;
}

export function Title({ children, conVolver = true }: { children: ReactNode; conVolver?: boolean }): JSX.Element {
  return (
    <div className="flex items-center gap-x-2">
      {conVolver ? (
        <CaretLeftIcon className="w-10 h-10 text-cancha-600 cursor-pointer" onClick={() => { window.history.back(); }} />
      ) : null}
      <div className="flex items-center justify-between gap-x-2">
        {children}
      </div>
    </div>
  );
}

export type Tono = "neutro" | "cancha" | "energia" | "marcador" | "peligro";

/** Color semántico para el estado de un partido. */
export function tonoPorEstado(estado: string): Tono {
  if (estado === "en_juego") return "energia";
  if (estado === "finalizado") return "cancha";
  return "neutro";
}

export function etiquetaPorEstado(estado: string): string {
  switch (estado) {
    case "en_juego":
      return "En juego";
    case "programado":
      return "Programado";
    case "finalizado":
      return "Finalizado";
    case "suspendido":
      return "Suspendido";
    default:
      return estado;
  }
}

export function Badge({ children, tono = "neutro", pulso = false }: { children: ReactNode; tono?: Tono; pulso?: boolean }): JSX.Element {
  const estilos =
    tono === "cancha"
      ? "bg-cancha-600 text-white"
      : tono === "energia"
        ? "bg-energia-400 text-cancha-950"
        : tono === "marcador"
          ? "bg-marcador-100 text-marcador-700"
          : tono === "peligro"
            ? "bg-red-600 text-white"
            : "bg-cancha-950/10 text-cancha-950";
  return (
    <span className={`inline-block text-xs px-2 py-1 rounded-full ${estilos}${pulso ? " animate-pulse" : ""}`}>{children}</span>
  );
}

/**
 * Encabezados de sección (h2): un solo peso en toda la página.
 * Escala tipográfica: marcador del h1 (text-4xl font-bold) > sección > subtítulo.
 */
export function SectionHeading({ children, className = "" }: { children: ReactNode; className?: string }): JSX.Element {
  return <h2 className={`text-base font-semibold mb-2 ${className}`}>{children}</h2>;
}

/** Subtítulos (h3): equipos, autogoles, etc. Un solo peso en toda la página. */
export function SubHeading({ children, className = "" }: { children: ReactNode; className?: string }): JSX.Element {
  return <h3 className={`text-sm font-semibold mb-1 ${className}`}>{children}</h3>;
}

/** Chevron visible siempre que indica que la tarjeta es un enlace. Solo usar dentro de un <Link>. */
export function IndicioEnlace(): JSX.Element {
  return <ChevronRightIcon aria-hidden="true" className="w-5 h-5 shrink-0 text-cancha-600" />;
}

export function Loading({ texto = "Cargando..." }: { texto?: string }): JSX.Element {
  return <p className="py-8 text-center text-cancha-950/75">{texto}</p>;
}

export function SkeletonFilas({ filas = 3 }: { filas?: number }): JSX.Element {
  return (
    <div className="flex flex-col gap-2" aria-label="Cargando" role="status">
      {Array.from({ length: filas }, (_, i) => (
        <div key={i} className="rounded-xl bg-cancha-950/10 animate-pulse min-h-14" />
      ))}
    </div>
  );
}

export function ErrorMsg({ error, onRetry }: { error: unknown; onRetry?: () => void }): JSX.Element {
  return (
    <div className="py-4 text-center">
      <p className="text-red-700">{mensajeError(error)}</p>
      {onRetry ? (
        <button className="mt-2 underline text-cancha-800 min-h-11" onClick={onRetry} type="button">
          Reintentar
        </button>
      ) : null}
    </div>
  );
}

export function Empty({ texto }: { texto: string }): JSX.Element {
  return <p className="py-8 text-center text-cancha-950/75">{texto}</p>;
}

export function ActorLine({ createdBy, createdAt }: { createdBy: { username: string } | null; createdAt: string | null }): JSX.Element {
  if (!createdBy) return <span className="text-cancha-950/40">sin registro</span>;
  const fecha = createdAt ? new Date(createdAt).toLocaleString("es") : "";
  return (
    <span className="text-xs text-cancha-950/60">
      {createdBy.username}
      {fecha ? ` · ${fecha}` : ""}
    </span>
  );
}

/** Bottom sheet móvil sobre Radix Dialog. */
export function Sheet({
  open,
  onOpenChange,
  title,
  children,
  onOpenAutoFocus = (e: Event) => { e.preventDefault(); },
  conCerrar = false,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  title: string;
  children: ReactNode;
  onOpenAutoFocus?: (e: Event) => void;
  /** Muestra una X en la esquina superior derecha para cerrar. */
  conCerrar?: boolean;
}): JSX.Element {
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 bg-black/40" />
        <Dialog.Content
          aria-describedby={undefined}
          onOpenAutoFocus={onOpenAutoFocus}
          className="fixed bottom-0 left-0 right-0 z-50 mx-auto max-w-2xl bg-white rounded-t-2xl p-4 pb-8 max-h-[80vh] overflow-y-auto"
        >
          {conCerrar ? (
            <Dialog.Close
              aria-label="Cerrar"
              className="absolute right-2 top-2 flex h-11 w-11 items-center justify-center rounded-lg text-cancha-950/70 active:bg-cancha-950/10"
            >
              <Cross1Icon className="h-5 w-5" />
            </Dialog.Close>
          ) : null}
          <Dialog.Title className="font-bold text-lg mb-3 pr-10">{title}</Dialog.Title>
          {children}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

/** Toast inferior simple con acción. */
export function Toast({ texto, accionTxt, onAccion }: { texto: string; accionTxt: string; onAccion: () => void }): JSX.Element {
  return (
    <div className="fixed bottom-4 left-3 right-3 z-50 mx-auto max-w-2xl bg-cancha-950 text-white rounded-xl px-4 py-3 flex items-center justify-between gap-3">
      <span>{texto}</span>
      <button type="button" onClick={onAccion} className="font-bold underline min-h-11 px-2">
        {accionTxt}
      </button>
    </div>
  );
}
