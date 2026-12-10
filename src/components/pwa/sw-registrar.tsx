"use client";

import { useEffect } from "react";

/** Registra el service worker en producción. */
export function ServiceWorkerRegistrar() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;
    navigator.serviceWorker.register("/sw.js", { scope: "/" }).catch((err) => {
      console.error("No se pudo registrar el service worker", err);
    });
  }, []);
  return null;
}
