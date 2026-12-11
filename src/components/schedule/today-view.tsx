"use client";

import { CheckCircle2, Clock3, Coffee, DoorOpen, LogOut, MapPin, PartyPopper, Sunrise, UserRound, UserX } from "lucide-react";
import { useNow } from "@/hooks/use-now";
import {
  computeDayState,
  findNextClassDay,
  formatClock,
  formatCountdown,
  formatDuration,
  type ClassChange,
  type DayState,
  type ScheduleBlock,
  type ScheduleException,
  type TimedBlock,
} from "@/lib/schedule/engine";
import { Card } from "@/components/ui/card";
import { cn } from "@/lib/cn";

const dateFmt = new Intl.DateTimeFormat("es-MX", { weekday: "long", day: "numeric", month: "long" });
const dayFmt = new Intl.DateTimeFormat("es-MX", { weekday: "long", day: "numeric", month: "short" });

export function TodayView({
  firstName,
  blocks,
  exceptions,
  changes = [],
  heading,
}: {
  firstName?: string;
  blocks: ScheduleBlock[];
  exceptions: ScheduleException[];
  /** Avisos del grupo: "el profe no vino" y "nos dejan ir antes". */
  changes?: ClassChange[];
  /** Reemplaza el saludo (p. ej. en el perfil de un amigo). */
  heading?: React.ReactNode;
}) {
  const now = useNow();

  if (!now) return <TodaySkeleton />;

  const state = computeDayState(now, blocks, exceptions, changes);
  const greeting = now.getHours() < 12 ? "Buenos días" : now.getHours() < 19 ? "Buenas tardes" : "Buenas noches";

  return (
    <div className="flex flex-col gap-5">
      {heading ?? (
        <header className="animate-fade-up">
          <p className="text-[13px] font-medium first-letter:uppercase text-muted">{dateFmt.format(now)}</p>
          <h1 className="mt-0.5 text-[28px] font-semibold leading-tight tracking-tight">
            {greeting}
            {firstName ? `, ${firstName}` : ""}
          </h1>
        </header>
      )}

      {state.dismissalTime && state.phase !== "dismissed" && (
        <div className="flex items-center gap-2.5 rounded-2xl bg-cyan-glow/10 px-4 py-3 text-[14px] text-cyan-glow ring-1 ring-inset ring-cyan-glow/25 animate-fade-up">
          <LogOut className="size-4 shrink-0" aria-hidden />
          Hoy nos dejan ir a las {formatClock(state.dismissalTime)}.
        </div>
      )}

      <Hero state={state} now={now} blocks={blocks} exceptions={exceptions} changes={changes} />

      {state.blocks.length > 0 && (
        <section aria-labelledby="hoy" className="animate-fade-up [animation-delay:80ms]">
          <div className="mb-3 flex items-baseline justify-between px-1">
            <h2 id="hoy" className="text-[15px] font-semibold">
              Hoy {state.isSpecial && <span className="ml-1 rounded-full bg-warning/15 px-2 py-0.5 text-[11px] font-medium text-warning">Horario especial</span>}
            </h2>
            <span className="text-[13px] text-muted tabular">
              {state.classesDone} de {state.classesTotal} clases
            </span>
          </div>
          <ol className="flex flex-col gap-2">
            {state.blocks.map((b) => (
              <BlockRow key={b.id} block={b} />
            ))}
          </ol>
        </section>
      )}
    </div>
  );
}

function Hero({ state, now, blocks, exceptions, changes }: { state: DayState; now: Date; blocks: ScheduleBlock[]; exceptions: ScheduleException[]; changes: ClassChange[] }) {
  const cur = state.current;

  if (cur) {
    const isBreak = cur.kind === "break";
    return (
      <Card className="relative overflow-hidden p-5 animate-fade-up sm:p-6">
        <Glow color={cur.color} />
        <div className="relative">
          <div className="flex items-center gap-2 text-[12px] font-semibold uppercase tracking-wider" style={{ color: cur.color }}>
            <span className="size-2 rounded-full animate-pulse-dot" style={{ background: cur.color }} />
            {isBreak ? "Receso" : "En clase ahora"}
          </div>
          <h2 className="mt-2 text-[24px] font-semibold uppercase leading-tight tracking-wide">{cur.title}</h2>
          <p className="mt-1 text-[15px] text-muted tabular">
            {formatClock(cur.startTime)} – {formatClock(cur.endTime)}
          </p>

          <div className="mt-6">
            <p className="text-[13px] text-muted">Termina en</p>
            <p className="text-[60px] font-semibold leading-none tracking-[-0.04em] tabular sm:text-[64px]" aria-live="off">
              {formatCountdown(state.secondsToCurrentEnd ?? 0)}
            </p>
          </div>

          <div className="mt-5 h-1.5 overflow-hidden rounded-full bg-line-strong" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(cur.progress * 100)} aria-label="Avance de la clase">
            <div className="h-full rounded-full transition-[width] duration-1000 ease-linear" style={{ width: `${cur.progress * 100}%`, background: `linear-gradient(90deg, ${cur.color}, #22D3EE)` }} />
          </div>

          {!isBreak && (cur.teacher || cur.room) && (
            <div className="mt-4 flex flex-wrap gap-x-5 gap-y-1.5 text-[13px] text-muted">
              {cur.teacher && <span className="inline-flex items-center gap-1.5"><UserRound className="size-3.5" />{cur.teacher}</span>}
              {cur.room && <span className="inline-flex items-center gap-1.5"><MapPin className="size-3.5" />Salón {cur.room}</span>}
            </div>
          )}

          {state.nextBlock && <NextUp block={state.nextBlock} seconds={state.secondsToNextStart} />}
        </div>
      </Card>
    );
  }

  if (state.phase === "before" || state.phase === "gap") {
    const next = state.nextBlock!;
    return (
      <Card className="relative overflow-hidden p-5 animate-fade-up sm:p-6">
        <Glow color={next.color} />
        <div className="relative">
          <div className="flex items-center gap-2 text-[12px] font-semibold uppercase tracking-wider text-cyan-glow">
            {state.phase === "before" ? <Sunrise className="size-4" /> : <DoorOpen className="size-4" />}
            {state.phase === "before" ? "Tu día empieza pronto" : "Hora libre"}
          </div>
          {state.cancelledNow && (
            <p className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-warning/15 px-2.5 py-1 text-[12px] font-medium text-warning">
              <UserX className="size-3.5" aria-hidden /> El profe de {state.cancelledNow.title} no vino
            </p>
          )}
          <h2 className="mt-2 text-[22px] font-semibold leading-tight">
            {next.kind === "break" ? next.title : <>Siguiente: <span className="uppercase">{next.title}</span></>}
          </h2>
          <p className="mt-1 text-[15px] text-muted tabular">
            {formatClock(next.startTime)} – {formatClock(next.endTime)}
            {next.room ? ` · Salón ${next.room}` : ""}
          </p>
          <div className="mt-6">
            <p className="text-[13px] text-muted">Empieza en</p>
            <p className="text-[60px] font-semibold leading-none tracking-[-0.04em] tabular sm:text-[64px]">{formatCountdown(state.secondsToNextStart ?? 0)}</p>
          </div>
        </div>
      </Card>
    );
  }

  const upcoming = findNextClassDay(now, blocks, exceptions, 14, changes);
  const title =
    state.phase === "after"
      ? "¡Terminaste por hoy!"
      : state.phase === "dismissed"
        ? "¡Ya se pueden ir!"
        : state.phase === "day_off"
          ? "Hoy no hay clases"
          : "Sin clases hoy";
  const Icon = state.phase === "after" || state.phase === "dismissed" ? PartyPopper : state.phase === "day_off" ? Coffee : CheckCircle2;
  return (
    <Card className="relative overflow-hidden p-6 animate-fade-up">
      <Glow color="#7C5CFF" />
      <div className="relative">
        <Icon className="size-8 text-brand-300" aria-hidden />
        <h2 className="mt-3 text-[22px] font-semibold">{title}</h2>
        {state.note && <p className="mt-1 text-[15px] text-muted">{state.note}</p>}
        {state.phase === "dismissed" && (
          <p className="mt-1 text-[15px] text-muted">
            {state.dismissalTime ? `Hoy nos dejaron salir a las ${formatClock(state.dismissalTime)}.` : "Hoy ya no hay más clases."}
          </p>
        )}
        {blocks.length === 0 ? (
          <p className="mt-1 text-[15px] text-muted">Aún no tienes clases en tu horario.</p>
        ) : upcoming ? (
          <p className="mt-3 text-[15px] text-muted">
            Tu próxima clase es <span className="font-medium text-fg">{upcoming.first.title}</span> el{" "}
            {dayFmt.format(upcoming.date)} a las {formatClock(upcoming.first.startTime)}.
          </p>
        ) : (
          <p className="mt-3 text-[15px] text-muted">No hay clases en los próximos 14 días.</p>
        )}
      </div>
    </Card>
  );
}

function NextUp({ block, seconds }: { block: TimedBlock; seconds: number | null }) {
  return (
    <div className="mt-5 flex items-center justify-between gap-3 rounded-2xl bg-hover px-4 py-3 ring-1 ring-inset ring-line">
      <div className="min-w-0">
        <p className="text-[12px] text-muted">Después</p>
        <p className="truncate font-medium">{block.title}</p>
      </div>
      <div className="text-right">
        <p className="text-[12px] text-muted">{formatClock(block.startTime)}</p>
        <p className="text-[15px] font-semibold tabular">en {formatCountdown(seconds ?? 0)}</p>
      </div>
    </div>
  );
}

function BlockRow({ block: b }: { block: TimedBlock }) {
  const cancelled = b.cancelled !== null;
  const done = b.status === "done" && !cancelled;
  const current = b.status === "current" && !cancelled;
  return (
    <li
      className={cn(
        "relative flex items-stretch gap-3 overflow-hidden rounded-2xl p-3.5 ring-1 ring-inset transition-all",
        current ? "bg-ink-700/80 ring-brand-500/60 shadow-[0_0_0_4px_rgb(124_92_255/0.12)]" : "bg-ink-800/60 ring-line",
        (done || cancelled) && "opacity-50",
      )}
      aria-current={current ? "time" : undefined}
    >
      <span className="w-1 shrink-0 rounded-full" style={{ background: b.color }} aria-hidden />
      <div className="w-[68px] shrink-0 text-[13px] tabular">
        <p className="font-medium">{formatClock(b.startTime).replace(" ", " ")}</p>
        <p className="text-muted">{formatClock(b.endTime).replace(" ", " ")}</p>
      </div>
      <div className="min-w-0 flex-1">
        <p className={cn("flex items-center gap-1.5 truncate font-medium", (done || cancelled) && "line-through decoration-muted")}>
          {b.kind === "break" && <Coffee className="size-3.5 text-cyan-glow" aria-hidden />}
          {b.title}
        </p>
        <p className="mt-0.5 flex flex-wrap gap-x-3 text-[12px] text-muted">
          <span className="inline-flex items-center gap-1"><Clock3 className="size-3" />{formatDuration(b.durationMinutes)}</span>
          {b.teacher && <span className="inline-flex items-center gap-1"><UserRound className="size-3" />{b.teacher}</span>}
          {b.room && <span className="inline-flex items-center gap-1"><MapPin className="size-3" />{b.room}</span>}
        </p>
      </div>
      <div className="flex shrink-0 items-center">
        {done && <CheckCircle2 className="size-5 text-success" aria-label="Terminada" />}
        {current && <span className="rounded-full bg-brand-500/20 px-2 py-0.5 text-[11px] font-semibold text-brand-300">Ahora</span>}
        {b.cancelled === "teacher_absent" && <span className="rounded-full bg-warning/15 px-2 py-0.5 text-[11px] font-semibold text-warning">No vino el profe</span>}
        {b.cancelled === "early_dismissal" && <span className="rounded-full bg-cyan-glow/15 px-2 py-0.5 text-[11px] font-semibold text-cyan-glow">Salida temprano</span>}
      </div>
    </li>
  );
}

function Glow({ color }: { color: string }) {
  return <div className="pointer-events-none absolute -right-16 -top-24 size-64 rounded-full opacity-25 blur-3xl" style={{ background: color }} aria-hidden />;
}

function TodaySkeleton() {
  return (
    <div className="flex flex-col gap-5" aria-busy="true" aria-label="Cargando tu horario">
      <div className="h-14 w-2/3 animate-pulse rounded-2xl bg-ink-800" />
      <div className="h-64 animate-pulse rounded-[var(--radius-card)] bg-ink-800" />
      <div className="h-16 animate-pulse rounded-2xl bg-ink-800" />
      <div className="h-16 animate-pulse rounded-2xl bg-ink-800" />
    </div>
  );
}
