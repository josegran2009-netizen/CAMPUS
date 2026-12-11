import "server-only";
import { createClient } from "@/lib/supabase/server";
import type { ClassChange } from "@/lib/schedule/engine";

export interface ClassChangeRow {
  id: string;
  group_id: string;
  date: string;
  kind: "teacher_absent" | "early_dismissal";
  start_time: string;
  end_time: string | null;
  title: string | null;
}

/** Avisos del grupo de ayer en adelante ("el profe no vino", "nos dejan ir antes"). */
export async function getClassChanges(groupId: string | null): Promise<ClassChangeRow[]> {
  if (!groupId) return [];
  const supabase = await createClient();
  const since = new Date(Date.now() - 2 * 86_400_000).toISOString().slice(0, 10);
  const { data, error } = await supabase
    .from("class_changes")
    .select("id, group_id, date, kind, start_time, end_time, title")
    .eq("group_id", groupId)
    .gte("date", since)
    .order("date")
    .order("start_time");
  // Si aún no se corre el SQL de esta etapa, la app sigue funcionando sin avisos.
  if (error) return [];
  return (data ?? []) as ClassChangeRow[];
}

export function toEngineChanges(rows: ClassChangeRow[]): ClassChange[] {
  return rows.map((r) => ({
    id: r.id,
    date: r.date,
    kind: r.kind,
    startTime: r.start_time.slice(0, 5),
    endTime: r.end_time ? r.end_time.slice(0, 5) : null,
    title: r.title,
  }));
}
