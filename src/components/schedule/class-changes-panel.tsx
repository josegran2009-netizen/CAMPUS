"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ChevronRight, Loader2, LogOut, Megaphone, Undo2, UserX } from "lucide-react";
import { useNow } from "@/hooks/use-now";
import { blocksForDate, formatClock, toDateKey, type ClassChange, type ScheduleBlock, type ScheduleException } from "@/lib/schedule/engine";
import { addClassChange, removeClassChange, type ClassChangeInput } from "@/app/(app)/inicio/actions";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/field";

const hhmm = (t: string) => t.slice(0, 5);

/**
 * Panel para el administrador: avisar al grupo que el profe no vino o que
 * los dejan ir antes. Cada aviso manda una notificación push a todo el grupo.
 */
export function ClassChangesPanel({
  groupId,
  groupLabel,
  blocks,
  exceptions,
  changes,
}: {
  groupId: string;
  groupLabel: string | null;
  /** Horario oficial del grupo. */
  blocks: ScheduleBlock[];
  exceptions: ScheduleException[];
  changes: ClassChange[];
}) {
  const now = useNow(30_000);
  const router = useRouter();
  const [pending, start] = useTransition();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [leaveAt, setLeaveAt] = useState<string>("");

  if (!now) return null;
  const date = toDateKey(now);
  const today = changes.filter((c) => c.date === date);
  const dismissal = today.find((c) => c.kind === "early_dismissal") ?? null;
  const { blocks: todays, dayOff } = blocksForDate(now, blocks, exceptions);
  const classes = todays.filter((b) => b.kind === "class");
  const nowHHMM = `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;

  function run(key: string, confirmText: string | null, fn: () => Promise<{ error?: string }>) {
    if (confirmText && !window.confirm(confirmText)) return;
    setError(null);
    setBusy(key);
    start(async () => {
      const res = await fn();
      setBusy(null);
      if (res.error) setError(res.error);
      else router.refresh();
    });
  }

  function markAbsent(b: ScheduleBlock) {
    const input: ClassChangeInput = { kind: "teacher_absent", groupId, date, startTime: hhmm(b.startTime), endTime: hhmm(b.endTime), title: b.title };
    run(b.id, `¿Avisar a todo el grupo que hoy no vino el profe de ${b.title}?`, () => addClassChange(input));
  }

  function markEarly() {
    const time = leaveAt || nowHHMM;
    run("early", `¿Avisar a todo el grupo que hoy se pueden ir desde las ${formatClock(time)}?`, () =>
      addClassChange({ kind: "early_dismissal", groupId, date, startTime: time }),
    );
  }

  return (
    <Card className="mt-5 overflow-hidden animate-fade-up">
      <details className="group/p">
        <summary className="flex cursor-pointer list-none items-center gap-3 p-4 hover:bg-hover">
          <Megaphone className="size-5 text-brand-300" aria-hidden />
          <span className="min-w-0 flex-1">
            <span className="block font-semibold">Avisos del grupo</span>
            <span className="block truncate text-[12px] text-muted">
              {groupLabel ?? "Tu grupo"} · sólo lo ves tú (admin)
            </span>
          </span>
          {today.length > 0 && <span className="rounded-full bg-warning/15 px-2 py-0.5 text-[12px] font-medium text-warning">{today.length} hoy</span>}
          <ChevronRight className="size-4 text-subtle transition-transform group-open/p:rotate-90" aria-hidden />
        </summary>

        <div className="flex flex-col gap-5 px-4 pb-4">
          <p className="text-[13px] text-muted">Al tocar un botón, a todo el grupo le llega una notificación y su pantalla de inicio se ajusta sola.</p>

          {error && <p className="rounded-xl bg-danger/10 px-3 py-2 text-[13px] text-danger" role="alert">{error}</p>}

          <section>
            <h3 className="mb-2 flex items-center gap-1.5 text-[13px] font-semibold"><UserX className="size-4 text-warning" aria-hidden /> El profe no vino</h3>
            {dayOff || classes.length === 0 ? (
              <p className="text-[13px] text-muted">Hoy no hay clases en el horario oficial del grupo.</p>
            ) : (
              <ul className="divide-y divide-line overflow-hidden rounded-2xl bg-ink-850 ring-1 ring-inset ring-line">
                {classes.map((b) => {
                  const mark = today.find((c) => c.kind === "teacher_absent" && c.startTime === hhmm(b.startTime));
                  return (
                    <li key={b.id} className="flex items-center gap-3 p-3">
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium">{b.title}</p>
                        <p className="text-[12px] text-muted tabular">{formatClock(b.startTime)} – {formatClock(b.endTime)}</p>
                      </div>
                      {mark ? (
                        <Button size="sm" variant="ghost" disabled={pending} onClick={() => run(mark.id, null, () => removeClassChange(mark.id))}>
                          {busy === mark.id ? <Loader2 className="size-4 animate-spin" /> : <Undo2 className="size-4" />} Deshacer
                        </Button>
                      ) : (
                        <Button size="sm" variant="secondary" disabled={pending} onClick={() => markAbsent(b)}>
                          {busy === b.id && <Loader2 className="size-4 animate-spin" />} No vino
                        </Button>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          <section>
            <h3 className="mb-2 flex items-center gap-1.5 text-[13px] font-semibold"><LogOut className="size-4 text-cyan-glow" aria-hidden /> Nos dejan ir antes</h3>
            {dismissal ? (
              <div className="flex items-center gap-3 rounded-2xl bg-ink-850 p-3 ring-1 ring-inset ring-line">
                <p className="flex-1 text-sm">Hoy salen a las <span className="font-semibold">{formatClock(dismissal.startTime)}</span></p>
                <Button size="sm" variant="ghost" disabled={pending} onClick={() => run(dismissal.id, null, () => removeClassChange(dismissal.id))}>
                  {busy === dismissal.id ? <Loader2 className="size-4 animate-spin" /> : <Undo2 className="size-4" />} Deshacer
                </Button>
              </div>
            ) : (
              <div className="flex items-end gap-2">
                <label className="flex-1">
                  <span className="mb-1 block px-1 text-[12px] text-muted">Se pueden ir desde</span>
                  <Input type="time" value={leaveAt || nowHHMM} onChange={(e) => setLeaveAt(e.target.value)} aria-label="Hora de salida" />
                </label>
                <Button className="h-12" disabled={pending} onClick={markEarly}>
                  {busy === "early" && <Loader2 className="size-4 animate-spin" />} Avisar
                </Button>
              </div>
            )}
          </section>
        </div>
      </details>
    </Card>
  );
}
