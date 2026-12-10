"use client";

import { useEffect, useState } from "react";

/**
 * Hora actual del dispositivo, actualizada cada segundo y alineada al cambio
 * de segundo del reloj. Devuelve null en el primer render (servidor y
 * cliente) para evitar diferencias de hidratación: la hora la decide el
 * dispositivo, nunca el servidor.
 */
export function useNow(intervalMs = 1000): Date | null {
  const [now, setNow] = useState<Date | null>(null);

  useEffect(() => {
    let timeout: ReturnType<typeof setTimeout>;
    const tick = () => {
      const d = new Date();
      setNow(d);
      timeout = setTimeout(tick, intervalMs - (d.getTime() % intervalMs) + 5);
    };
    tick();
    // Al volver a la app (iOS congela las pestañas en segundo plano) se recalcula de inmediato.
    const onVisible = () => {
      if (document.visibilityState === "visible") {
        clearTimeout(timeout);
        tick();
      }
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      clearTimeout(timeout);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [intervalMs]);

  return now;
}
