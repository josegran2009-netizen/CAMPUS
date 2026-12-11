"use client";

import { useEffect, useMemo, useSyncExternalStore } from "react";
import { RefreshCw, WifiOff } from "lucide-react";
import { TodayView } from "@/components/schedule/today-view";
import { OFFLINE_KEY, parseOfflineSnapshot } from "@/components/pwa/offline-snapshot";
import { Button } from "@/components/ui/button";

const noopSubscribe = () => () => {};

const savedFmt = new Intl.DateTimeFormat("es-MX", { weekday: "long", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });

/** Sin internet: muestra el último horario guardado en el teléfono (la cuenta regresiva sigue funcionando). */
export function OfflineSchedule() {
  // Lee la copia guardada en el teléfono (en el servidor no existe: "pending").
  const raw = useSyncExternalStore(
    noopSubscribe,
    () => {
      try {
        return localStorage.getItem(OFFLINE_KEY) ?? "";
      } catch {
        return "";
      }
    },
    () => "pending",
  );
  const snap = useMemo(() => (raw === "pending" ? undefined : parseOfflineSnapshot(raw)), [raw]);

  useEffect(() => {
    // Al volver el internet, recarga la página real.
    const back = () => window.location.reload();
    window.addEventListener("online", back);
    return () => window.removeEventListener("online", back);
  }, []);

  if (snap === undefined) return null;

  if (!snap) {
    return (
      <div className="flex flex-col items-center gap-4 text-center">
        <WifiOff className="size-10 text-muted" aria-hidden />
        <div>
          <h1 className="text-xl font-semibold">Sin conexión</h1>
          <p className="mt-2 max-w-xs text-sm text-muted">
            Revisa tu internet. Abre CAMPUS una vez con internet y después podrás ver tu horario aunque no tengas señal.
          </p>
        </div>
        <Button variant="secondary" onClick={() => window.location.reload()}><RefreshCw className="size-4" /> Reintentar</Button>
      </div>
    );
  }

  return (
    <div className="flex w-full flex-col gap-4">
      <div className="flex items-center gap-3 rounded-2xl bg-warning/10 px-4 py-3 text-[13px] text-warning ring-1 ring-inset ring-warning/25">
        <WifiOff className="size-4 shrink-0" aria-hidden />
        <span className="flex-1">
          Sin internet. Es tu horario guardado el <span className="first-letter:lowercase">{savedFmt.format(new Date(snap.savedAt))}</span>; los avisos nuevos llegarán al reconectarte.
        </span>
        <button type="button" onClick={() => window.location.reload()} className="shrink-0 rounded-full p-1 hover:bg-hover" aria-label="Reintentar">
          <RefreshCw className="size-4" />
        </button>
      </div>
      <TodayView firstName={snap.firstName} blocks={snap.blocks} exceptions={snap.exceptions} changes={snap.changes} />
    </div>
  );
}
