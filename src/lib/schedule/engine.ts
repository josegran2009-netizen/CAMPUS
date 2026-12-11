/**
 * Motor de horarios de CAMPUS.
 *
 * Funciones puras (sin React ni Supabase) que, a partir de la hora real del
 * dispositivo y de los bloques almacenados, calculan qué clase está en curso,
 * cuáles terminaron, cuál sigue y cuánto falta. Toda la UI de cuenta regresiva
 * depende de este módulo, por eso está cubierto con pruebas.
 */

export type BlockKind = "class" | "break";

export interface ScheduleBlock {
  id: string;
  /** Día ISO: 1 = lunes … 7 = domingo. Nulo si el bloque es de una fecha específica. */
  weekday: number | null;
  /** Fecha específica "YYYY-MM-DD" (horario especial). */
  specificDate: string | null;
  /** "HH:MM" o "HH:MM:SS" en hora local del dispositivo. */
  startTime: string;
  endTime: string;
  kind: BlockKind;
  title: string;
  color: string;
  teacher: string | null;
  room: string | null;
}

export interface ScheduleException {
  date: string; // YYYY-MM-DD
  kind: "no_classes" | "special";
  note: string | null;
}

/**
 * Avisos del grupo para una fecha:
 *  - teacher_absent: la clase que coincide con startTime–endTime no hay.
 *  - early_dismissal: desde startTime ya no hay clases.
 */
export interface ClassChange {
  id: string;
  date: string; // YYYY-MM-DD
  kind: "teacher_absent" | "early_dismissal";
  startTime: string;
  endTime: string | null;
  title: string | null;
}

export type CancelReason = "teacher_absent" | "early_dismissal";

export type BlockStatus = "done" | "current" | "upcoming";

export interface TimedBlock extends ScheduleBlock {
  start: Date;
  end: Date;
  durationMinutes: number;
  status: BlockStatus;
  /** 0–1, sólo significativo cuando status = current. */
  progress: number;
  /** Si no hay esta clase por un aviso del grupo. */
  cancelled: CancelReason | null;
}

export type DayPhase =
  | "no_blocks" // no hay bloques registrados ese día
  | "day_off" // excepción: día sin clases
  | "before" // aún no empieza el primer bloque
  | "in_block" // un bloque (clase o receso) está en curso
  | "gap" // entre bloques (hora libre)
  | "after" // ya terminó el último bloque
  | "dismissed"; // nos dejaron ir antes (o no queda ninguna clase por avisos)

export interface DayState {
  phase: DayPhase;
  date: string;
  isSpecial: boolean;
  note: string | null;
  blocks: TimedBlock[];
  current: TimedBlock | null;
  /** Siguiente bloque de tipo clase que aún no empieza. */
  nextClass: TimedBlock | null;
  /** Siguiente bloque de cualquier tipo que aún no empieza. */
  nextBlock: TimedBlock | null;
  /** Segundos para que termine el bloque actual. */
  secondsToCurrentEnd: number | null;
  /** Segundos para que inicie el siguiente bloque. */
  secondsToNextStart: number | null;
  classesTotal: number;
  classesDone: number;
  /** Hora ("HH:MM") desde la que nos dejan ir hoy, si hay aviso. */
  dismissalTime: string | null;
  /** Clase cancelada que estaría en curso ahora (p. ej. el profe no vino). */
  cancelledNow: TimedBlock | null;
}

/** "YYYY-MM-DD" según la fecha local del dispositivo. */
export function toDateKey(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

/** Día ISO (1 = lunes … 7 = domingo). */
export function isoWeekday(d: Date): number {
  const js = d.getDay();
  return js === 0 ? 7 : js;
}

/** Convierte "HH:MM[:SS]" a un Date en la fecha local de `day`. */
export function atTime(day: Date, time: string): Date {
  const [h, m, s] = time.split(":").map((n) => Number.parseInt(n, 10));
  if ([h, m].some((n) => Number.isNaN(n))) {
    throw new Error(`Hora inválida: ${time}`);
  }
  return new Date(day.getFullYear(), day.getMonth(), day.getDate(), h, m, Number.isNaN(s) ? 0 : (s ?? 0), 0);
}

function minutesBetween(a: Date, b: Date) {
  return Math.round((b.getTime() - a.getTime()) / 60000);
}

/**
 * Bloques que aplican a una fecha:
 *  - excepción "no_classes" → ninguno.
 *  - si hay bloques con fecha específica para ese día (o excepción "special"),
 *    se usan sólo esos (horario especial).
 *  - si no, los bloques del día de la semana.
 */
export function blocksForDate(
  day: Date,
  blocks: ScheduleBlock[],
  exceptions: ScheduleException[],
): { blocks: ScheduleBlock[]; dayOff: boolean; isSpecial: boolean; note: string | null } {
  const key = toDateKey(day);
  const exception = exceptions.find((e) => e.date === key) ?? null;
  if (exception?.kind === "no_classes") {
    return { blocks: [], dayOff: true, isSpecial: false, note: exception.note };
  }
  const special = blocks.filter((b) => b.specificDate === key);
  if (special.length > 0 || exception?.kind === "special") {
    return { blocks: sortBlocks(special), dayOff: false, isSpecial: true, note: exception?.note ?? null };
  }
  const weekday = isoWeekday(day);
  return {
    blocks: sortBlocks(blocks.filter((b) => b.specificDate === null && b.weekday === weekday)),
    dayOff: false,
    isSpecial: false,
    note: null,
  };
}

function sortBlocks(blocks: ScheduleBlock[]) {
  return [...blocks].sort((a, b) => a.startTime.localeCompare(b.startTime));
}

/** "7:05" o "07:05:00" → minutos desde medianoche. */
function toMinutes(time: string): number {
  const [h, m] = time.split(":").map((n) => Number.parseInt(n, 10));
  return h * 60 + m;
}

/**
 * Aplica los avisos del grupo a los bloques de un día:
 *  - "El profe no vino": se cancela la clase que se empalma con ese horario.
 *  - "Nos dejan ir antes": se cancela todo lo que empieza a esa hora o después,
 *    y la clase en curso a esa hora termina en ese momento.
 */
export function applyClassChanges(
  dateKey: string,
  blocks: ScheduleBlock[],
  changes: ClassChange[],
): (ScheduleBlock & { cancelled: CancelReason | null })[] {
  const today = changes.filter((c) => c.date === dateKey);
  const dismissal = today.find((c) => c.kind === "early_dismissal") ?? null;
  const absences = today.filter((c) => c.kind === "teacher_absent" && c.endTime);
  const cut = dismissal ? toMinutes(dismissal.startTime) : null;

  return blocks.map((b) => {
    const start = toMinutes(b.startTime);
    const end = toMinutes(b.endTime);
    if (cut !== null && start >= cut) return { ...b, cancelled: "early_dismissal" as const };
    const absent =
      b.kind === "class" && absences.some((a) => toMinutes(a.startTime) < end && start < toMinutes(a.endTime!));
    if (absent) return { ...b, cancelled: "teacher_absent" as const };
    if (cut !== null && start < cut && cut < end) {
      return { ...b, endTime: dismissal!.startTime, cancelled: null };
    }
    return { ...b, cancelled: null };
  });
}

/** Calcula el estado del día para el instante `now`. */
export function computeDayState(
  now: Date,
  blocks: ScheduleBlock[],
  exceptions: ScheduleException[],
  changes: ClassChange[] = [],
): DayState {
  const { blocks: base, dayOff, isSpecial, note } = blocksForDate(now, blocks, exceptions);
  const dateKey = toDateKey(now);
  const today = applyClassChanges(dateKey, base, changes);
  const dismissalTime = dayOff ? null : (changes.find((c) => c.date === dateKey && c.kind === "early_dismissal")?.startTime ?? null);
  const t = now.getTime();

  const timed: TimedBlock[] = today.map((b) => {
    const start = atTime(now, b.startTime);
    const end = atTime(now, b.endTime);
    const status: BlockStatus = t >= end.getTime() ? "done" : t >= start.getTime() ? "current" : "upcoming";
    const total = end.getTime() - start.getTime();
    const progress = status === "done" ? 1 : status === "upcoming" ? 0 : Math.min(1, Math.max(0, (t - start.getTime()) / total));
    return { ...b, start, end, durationMinutes: minutesBetween(start, end), status, progress };
  });

  // Las clases canceladas se muestran en la lista, pero no cuentan para la cuenta regresiva.
  const active = timed.filter((b) => !b.cancelled);
  const current = active.find((b) => b.status === "current") ?? null;
  const nextBlock = active.find((b) => b.status === "upcoming") ?? null;
  const nextClass = active.find((b) => b.status === "upcoming" && b.kind === "class") ?? null;
  const classes = active.filter((b) => b.kind === "class");
  const cancelledNow = timed.find((b) => b.cancelled && b.kind === "class" && b.status === "current") ?? null;
  const dismissedAlready = dismissalTime !== null && t >= atTime(now, dismissalTime).getTime();

  let phase: DayPhase;
  if (dayOff) phase = "day_off";
  else if (timed.length === 0) phase = "no_blocks";
  else if (current) phase = "in_block";
  else if (active.length === 0 || (dismissedAlready && !nextBlock)) phase = "dismissed";
  else if (active.every((b) => b.status === "upcoming")) phase = "before";
  else if (active.every((b) => b.status === "done")) phase = "after";
  else phase = "gap";

  return {
    phase,
    date: dateKey,
    isSpecial,
    note,
    blocks: timed,
    current,
    nextClass,
    nextBlock,
    secondsToCurrentEnd: current ? Math.max(0, Math.ceil((current.end.getTime() - t) / 1000)) : null,
    secondsToNextStart: nextBlock ? Math.max(0, Math.ceil((nextBlock.start.getTime() - t) / 1000)) : null,
    classesTotal: classes.length,
    classesDone: classes.filter((b) => b.status === "done").length,
    dismissalTime,
    cancelledNow,
  };
}

/**
 * Busca el próximo día (a partir de mañana, hasta `maxDays`) que tenga clases
 * y devuelve su fecha y su primera clase.
 */
export function findNextClassDay(
  now: Date,
  blocks: ScheduleBlock[],
  exceptions: ScheduleException[],
  maxDays = 14,
  changes: ClassChange[] = [],
): { date: Date; first: TimedBlock } | null {
  for (let i = 1; i <= maxDays; i++) {
    const day = new Date(now.getFullYear(), now.getMonth(), now.getDate() + i);
    const { blocks: list } = blocksForDate(day, blocks, exceptions);
    const firstClass = applyClassChanges(toDateKey(day), list, changes).find((b) => b.kind === "class" && !b.cancelled);
    if (firstClass) {
      const start = atTime(day, firstClass.startTime);
      const end = atTime(day, firstClass.endTime);
      return {
        date: day,
        first: { ...firstClass, start, end, durationMinutes: minutesBetween(start, end), status: "upcoming", progress: 0, cancelled: null },
      };
    }
  }
  return null;
}

/** 1475 → "24:35"; 3725 → "1:02:05". */
export function formatCountdown(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  const mm = String(m).padStart(2, "0");
  const ss = String(sec).padStart(2, "0");
  return h > 0 ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
}

/** "07:00:00" → "7:00 AM" */
export function formatClock(time: string): string {
  const [hStr, mStr] = time.split(":");
  const h = Number.parseInt(hStr, 10);
  const suffix = h >= 12 ? "PM" : "AM";
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${mStr} ${suffix}`;
}

/** "90" → "1 h 30 min" */
export function formatDuration(minutes: number): string {
  if (minutes < 60) return `${minutes} min`;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m === 0 ? `${h} h` : `${h} h ${m} min`;
}

export const WEEKDAYS_ES = ["Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado", "Domingo"] as const;
