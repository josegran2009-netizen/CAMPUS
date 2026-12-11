import type { Metadata } from "next";
import { requireOnboardedProfile } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { getSchedule, getScheduleDays, getScheduleExceptions, getSubjectsAndTeachers } from "@/lib/data/schedule";
import { PageHeader } from "@/components/ui/page-header";
import { ScheduleEditor } from "@/components/schedule/schedule-editor";
import { ScheduleSource } from "@/components/schedule/schedule-source";
import { Alert } from "@/components/ui/alert";
import { Card } from "@/components/ui/card";

export const metadata: Metadata = { title: "Horario" };

export default async function Page({ searchParams }: PageProps<"/horario">) {
  const { user, profile } = await requireOnboardedProfile();
  const sp = await searchParams;
  const supabase = await createClient();

  // Garantiza que exista un horario activo (p. ej. si el oficial fue eliminado).
  let scheduleId = profile.active_schedule_id;
  if (!scheduleId) {
    const { data: own } = await supabase.from("schedules").select("id").eq("owner_id", user.id).limit(1).maybeSingle();
    if (own) scheduleId = own.id;
    else {
      const { data: created } = await supabase.from("schedules").insert({ owner_id: user.id, name: "Mi horario" }).select("id").single();
      scheduleId = created?.id ?? null;
    }
    if (scheduleId) await supabase.from("profiles").update({ active_schedule_id: scheduleId }).eq("id", user.id);
  }
  if (!scheduleId) {
    return <Alert>No se pudo preparar tu horario. Recarga la página.</Alert>;
  }

  // Todo en paralelo: un solo viaje de ida y vuelta a la base de datos.
  const [schedule, days, exceptions, catalog, official, personal] = await Promise.all([
    getSchedule(scheduleId),
    getScheduleDays(scheduleId),
    getScheduleExceptions(scheduleId, profile.campus_id),
    getSubjectsAndTeachers({ campusId: profile.campus_id, ownerId: user.id }),
    profile.group_id
      ? supabase.from("schedules").select("id").eq("group_id", profile.group_id).maybeSingle()
      : Promise.resolve({ data: null }),
    supabase.from("schedules").select("id").eq("owner_id", user.id).limit(1).maybeSingle(),
  ]);
  if (!schedule) return <Alert>No encontramos tu horario. Recarga la página.</Alert>;

  const isOfficial = Boolean(schedule.group_id);
  const editable = schedule.owner_id === user.id || (isOfficial && profile.role === "admin");

  return (
    <>
      <PageHeader eyebrow={isOfficial ? "Horario oficial" : "Horario personal"} title="Mi horario" />
      {sp.configurar === "1" && days.length === 0 && (
        <Card className="mb-6 p-4 text-sm text-muted animate-fade-up">
          Agrega tus clases día por día. Puedes incluir recesos y marcar días sin clases. Tu pantalla de inicio se actualizará al instante.
        </Card>
      )}
      <ScheduleSource isOfficial={isOfficial} hasOfficial={Boolean(official.data)} hasPersonal={Boolean(personal.data)} />
      <ScheduleEditor
        scheduleId={scheduleId}
        editable={editable}
        days={days}
        exceptions={exceptions}
        subjects={isOfficial ? catalog.subjects.filter((x) => x.campus_id) : catalog.subjects}
        teachers={isOfficial ? catalog.teachers.filter((x) => x.campus_id) : catalog.teachers}
      />
    </>
  );
}
