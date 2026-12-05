import { useEffect, useRef } from "react";

/**
 * Mantiene la pantalla activa mientras `enabled` sea true.
 * Degradación graceful: si el navegador no soporta Wake Lock API
 * (iOS, Firefox, contexto inseguro) o el request es denegado, falla silencioso.
 */
/** Libera el sentinel sin propagar errores (la API puede no existir o fallar). */
function soltar(sentinel: WakeLockSentinel | null | undefined): void {
  try {
    void Promise.resolve(sentinel?.release()).catch(() => { /* sin efecto */ });
  } catch {
    /* sin efecto */
  }
}

export function useWakeLock(enabled: boolean): void {
  const sentinelRef = useRef<WakeLockSentinel | null>(null);

  useEffect(() => {
    if (!enabled) {
      soltar(sentinelRef.current);
      sentinelRef.current = null;
      return;
    }

    if (!("wakeLock" in navigator)) return;

    navigator.wakeLock
      .request("screen")
      .then((sentinel) => {
        sentinelRef.current = sentinel;
      })
      .catch(() => {
        // Request denegado o sin soporte: silencioso.
      });
  }, [enabled]);

  // Soltar al ocultar pestaña, re-adquirir al volver si sigue enabled.
  useEffect(() => {
    if (!enabled || !("wakeLock" in navigator)) return;

    const onVisibilityChange = () => {
      if (document.visibilityState === "hidden") {
        sentinelRef.current?.release().catch(() => {});
        sentinelRef.current = null;
      } else {
        navigator.wakeLock
          .request("screen")
          .then((sentinel) => {
            sentinelRef.current = sentinel;
          })
          .catch(() => {});
      }
    };

    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => {
      document.removeEventListener("visibilitychange", onVisibilityChange);
      soltar(sentinelRef.current);
      sentinelRef.current = null;
    };
  }, [enabled]);
}
