"use client";

import { useState, useTransition } from "react";
import { Copy, Loader2 } from "lucide-react";
import { personalizeOfficial, switchActiveSchedule } from "@/app/(app)/horario/actions";
import { Button } from "@/components/ui/button";
import { Alert } from "@/components/ui/alert";
import { cn } from "@/lib/cn";

/** Selector entre horario oficial y personal, y opción de personalizar el oficial. */
export function ScheduleSource({ isOfficial, hasOfficial, hasPersonal }: { isOfficial: boolean; hasOfficial: boolean; hasPersonal: boolean }) {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const run = (fn: () => Promise<{ error?: string }>) =>
    start(async () => {
      setError(null);
      const res = await fn();
      if (res.error) setError(res.error);
    });

  return (
    <div className="mb-6 flex flex-col gap-3">
      {hasOfficial && hasPersonal && (
        <div className="grid grid-cols-2 gap-1 rounded-2xl bg-ink-800/70 p-1 ring-1 ring-inset ring-line" role="radiogroup" aria-label="Horario activo">
          {[
            { v: "official" as const, label: "Oficial del grupo", active: isOfficial },
            { v: "personal" as const, label: "Mi horario", active: !isOfficial },
          ].map((o) => (
            <button
              key={o.v}
              type="button"
              role="radio"
              aria-checked={o.active}
              disabled={pending || o.active}
              onClick={() => run(() => switchActiveSchedule(o.v))}
              className={cn("h-10 rounded-xl text-sm font-medium transition", o.active ? "bg-brand-500 text-white" : "text-muted hover:text-fg")}
            >
              {o.label}
            </button>
          ))}
        </div>
      )}
      {isOfficial && (
        <div className="flex flex-col gap-3 rounded-2xl bg-cyan-glow/[0.06] p-4 ring-1 ring-inset ring-cyan-glow/20 sm:flex-row sm:items-center">
          <p className="flex-1 text-sm text-muted">
            Estás usando el horario oficial de tu grupo. Sólo la administración de tu escuela puede modificarlo.
          </p>
          {!hasPersonal && (
            <Button size="sm" variant="secondary" disabled={pending} onClick={() => run(personalizeOfficial)}>
              {pending ? <Loader2 className="size-4 animate-spin" /> : <Copy className="size-4" />} Personalizar copia
            </Button>
          )}
        </div>
      )}
      {error && <Alert>{error}</Alert>}
    </div>
  );
}
