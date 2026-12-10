import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronLeft } from "lucide-react";
import { requireAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { getScheduleDays, getScheduleExceptions, getSubjectsAndTeachers } from "@/lib/data/schedule";
import { uuidSchema } from "@/lib/validation";
import { PageHeader } from "@/components/ui/page-header";
import { ScheduleEditor } from "@/components/schedule/schedule-editor";
import { Alert } from "@/components/ui/alert";

export const metadata: Metadata = { title: "Horario oficial" };

export default async function Page({ params }: PageProps<"/admin/horarios/[groupId]">) {
  await requireAdmin();
  const { groupId } = await params;
  if (!uuidSchema.safeParse(groupId).success) notFound();
  const supabase = await createClient();

  const { data: groupData } = await supabase
    .from("groups")
    .select("id, name, semester:semesters(name, campus_id, campus:campuses(name))")
    .eq("id", groupId)
    .maybeSingle();
  const group = groupData as unknown as { id: string; name: string; semester: { name: string; campus_id: string; campus: { name: string } | null } | null } | null;
  if (!group?.semester) notFound();

  // Crea el horario oficial del grupo la primera vez.
  let { data: schedule } = await supabase.from("schedules").select("id").eq("group_id", groupId).maybeSingle();
  if (!schedule) {
    const { data: created, error } = await supabase
      .from("schedules")
      .insert({ group_id: groupId, name: `Horario oficial ${group.name}` })
      .select("id")
      .single();
    if (error) return <Alert>No se pudo crear el horario oficial: {error.message}</Alert>;
    schedule = created;
  }

  const [days, exceptions, catalog] = await Promise.all([
    getScheduleDays(schedule.id),
    getScheduleExceptions(schedule.id, group.semester.campus_id),
    getSubjectsAndTeachers({ campusId: group.semester.campus_id, ownerId: null }),
  ]);

  return (
    <>
      <Link href="/admin" className="mb-3 inline-flex items-center gap-1 text-sm text-muted hover:text-fg">
        <ChevronLeft className="size-4" /> Catálogo
      </Link>
      <PageHeader eyebrow={`${group.semester.campus?.name ?? ""} · ${group.semester.name}`} title={`Grupo ${group.name}`} />
      <ScheduleEditor scheduleId={schedule.id} editable days={days} exceptions={exceptions} subjects={catalog.subjects} teachers={catalog.teachers} />
    </>
  );
}
