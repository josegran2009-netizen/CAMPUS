import "server-only";
import { createClient } from "@/lib/supabase/server";
import type { ScheduleBlock, ScheduleException } from "@/lib/schedule/engine";
import type { ScheduleDayRow, ScheduleExceptionRow, ScheduleRow } from "@/lib/types";

const DAY_COLUMNS =
  "id, schedule_id, weekday, specific_date, start_time, end_time, kind, subject_id, teacher_id, room, label, subject:subjects(name, color), teacher:teachers(full_name)";

export async function getSchedule(scheduleId: string) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("schedules")
    .select("id, group_id, owner_id, name")
    .eq("id", scheduleId)
    .maybeSingle();
  if (error) throw new Error(`No se pudo cargar el horario: ${error.message}`);
  return data as ScheduleRow | null;
}

export async function getScheduleDays(scheduleId: string): Promise<ScheduleDayRow[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("schedule_days")
    .select(DAY_COLUMNS)
    .eq("schedule_id", scheduleId)
    .order("weekday", { ascending: true, nullsFirst: false })
    .order("start_time", { ascending: true });
  if (error) throw new Error(`No se pudieron cargar las clases: ${error.message}`);
  return (data ?? []) as unknown as ScheduleDayRow[];
}

/** Excepciones del horario y días sin clases del plantel. */
export async function getScheduleExceptions(scheduleId: string, campusId: string | null): Promise<ScheduleExceptionRow[]> {
  const supabase = await createClient();
  const filter = campusId ? `schedule_id.eq.${scheduleId},campus_id.eq.${campusId}` : `schedule_id.eq.${scheduleId}`;
  const { data, error } = await supabase
    .from("schedule_exceptions")
    .select("id, schedule_id, campus_id, date, kind, note")
    .or(filter)
    .order("date");
  if (error) throw new Error(`No se pudieron cargar los días especiales: ${error.message}`);
  return (data ?? []) as ScheduleExceptionRow[];
}

export function toEngineBlocks(rows: ScheduleDayRow[]): ScheduleBlock[] {
  return rows.map((r) => ({
    id: r.id,
    weekday: r.weekday,
    specificDate: r.specific_date,
    startTime: r.start_time,
    endTime: r.end_time,
    kind: r.kind,
    title: r.kind === "break" ? (r.label ?? "Receso") : (r.subject?.name ?? r.label ?? "Clase"),
    color: r.kind === "break" ? "#22D3EE" : (r.subject?.color ?? "#7C5CFF"),
    teacher: r.teacher?.full_name ?? null,
    room: r.room,
  }));
}

export function toEngineExceptions(rows: ScheduleExceptionRow[]): ScheduleException[] {
  // Si el horario y el plantel tienen excepción el mismo día, gana la del horario.
  const byDate = new Map<string, ScheduleException>();
  for (const r of rows.filter((x) => x.campus_id)) byDate.set(r.date, { date: r.date, kind: r.kind, note: r.note });
  for (const r of rows.filter((x) => x.schedule_id)) byDate.set(r.date, { date: r.date, kind: r.kind, note: r.note });
  return [...byDate.values()];
}

/** Materias y profesores disponibles: los oficiales del plantel y, si aplica, los propios. */
export async function getSubjectsAndTeachers({ campusId, ownerId }: { campusId: string | null; ownerId: string | null }) {
  const supabase = await createClient();
  const scopes = [campusId ? `campus_id.eq.${campusId}` : null, ownerId ? `owner_id.eq.${ownerId}` : null].filter(Boolean).join(",");
  if (!scopes) return { subjects: [], teachers: [] };
  const [s, t] = await Promise.all([
    supabase.from("subjects").select("id, campus_id, owner_id, name, code, color").or(scopes).order("name"),
    supabase.from("teachers").select("id, campus_id, owner_id, full_name").or(scopes).order("full_name"),
  ]);
  if (s.error) throw new Error(`No se pudieron cargar las materias: ${s.error.message}`);
  if (t.error) throw new Error(`No se pudieron cargar los profesores: ${t.error.message}`);
  return { subjects: (s.data ?? []) as import("@/lib/types").Subject[], teachers: (t.data ?? []) as import("@/lib/types").Teacher[] };
}
