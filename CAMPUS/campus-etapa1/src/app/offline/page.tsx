import type { Metadata } from "next";
import { WifiOff } from "lucide-react";
import { Logo } from "@/components/ui/logo";

export const metadata: Metadata = { title: "Sin conexión" };

export default function Offline() {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-6 px-6 text-center">
      <Logo />
      <WifiOff className="size-10 text-muted" aria-hidden />
      <div>
        <h1 className="text-xl font-semibold">Sin conexión</h1>
        <p className="mt-2 max-w-xs text-sm text-muted">Revisa tu internet. CAMPUS se actualizará en cuanto vuelvas a estar en línea.</p>
      </div>
    </main>
  );
}
