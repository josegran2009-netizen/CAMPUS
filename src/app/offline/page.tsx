import type { Metadata } from "next";
import { Logo } from "@/components/ui/logo";
import { OfflineSchedule } from "@/components/pwa/offline-schedule";

export const metadata: Metadata = { title: "Sin conexión" };

/**
 * Página que el service worker muestra cuando no hay internet.
 * Lee del teléfono la última copia del horario (no toca la base de datos).
 */
export default function Offline() {
  return (
    <main className="pt-safe pb-safe mx-auto flex min-h-dvh w-full max-w-3xl flex-col items-center gap-6 px-4 py-8 sm:px-6">
      <Logo />
      <OfflineSchedule />
    </main>
  );
}
