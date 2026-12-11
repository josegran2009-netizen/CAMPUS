import type { Metadata } from "next";
import Link from "next/link";
import { CalendarPlus } from "lucide-react";
import { requireOnboardedProfile } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { getScheduleDays, getScheduleExceptions, toEngineBlocks, toEngineExceptions } from "@/lib/data/schedule";
import { getClassChanges, toEngineChanges } from "@/lib/data/class-changes";
import { getNavInfo } from "@/lib/data/social";
import { TodayView } from "@/components/schedule/today-view";
import { ClassChangesPanel } from "@/components/schedule/class-changes-panel";
import { SaveOfflineSnapshot } from "@/components/pwa/offline-snapshot";
import { Card } from "@/components/ui/card";
import { Alert } from "@/components/ui/alert";
import { buttonClasses } from "@/components/ui/button";

export const metadata: Metadata = { title: "Inicio" };

/** Horario oficial del grupo (para el panel de avisos del admin). */
async function getOfficialSchedule(groupId: string, campusId: string | null) {
  const supabase = await createClient();
  const { data } = await supabase.from("schedules").select("id").eq("group_id", groupId).maybeSingle();
  if (!data) return null;
  const [days, exceptions] = await Promise.all([getScheduleDays(data.id), getScheduleExceptions(data.id, campusId)]);
  return { blocks: toEngineBlocks(days), exceptions: toEngineExceptions(exceptions) };
}

export default async function Page({ searchParams }: PageProps<"/inicio">) {
  const { profile } = await requireOnboardedProfile();
  const sp = await searchParams;
  const firstName = profile.full_name.split(" ")[0] ?? "";
  const isAdmin = profile.role === "admin";

  // Todo en paralelo: un solo viaje de ida y vuelta.
  const scheduleId = profile.active_schedule_id;
  const [changeRows, official, nav, days, exceptions] = await Promise.all([
    getClassChanges(profile.group_id),
    isAdmin && profile.group_id ? getOfficialSchedule(profile.group_id, profile.campus_id) : Promise.resolve(null),
    isAdmin ? getNavInfo() : Promise.resolve(null),
    scheduleId ? getScheduleDays(scheduleId) : Promise.resolve([]),
    scheduleId ? getScheduleExceptions(scheduleId, profile.campus_id) : Promise.resolve([]),
  ]);
  const changes = toEngineChanges(changeRows);

  const panel =
    isAdmin && profile.group_id ? (
      official ? (
        <ClassChangesPanel groupId={profile.group_id} groupLabel={nav?.groupLabel ?? null} blocks={official.blocks} exceptions={official.exceptions} changes={changes} />
      ) : (
        <Card className="mt-5 p-4 text-[13px] text-muted">Avisos del grupo: tu grupo todavía no tiene horario oficial. Créalo en Administración.</Card>
      )
    ) : null;

  if (!scheduleId) {
    return (
      <>
        <Card className="p-8 text-center animate-fade-up">
          <CalendarPlus className="mx-auto size-10 text-brand-300" aria-hidden />
          <h1 className="mt-4 text-xl font-semibold">Aún no tienes un horario</h1>
          <p className="mt-2 text-sm text-muted">Configúralo para ver tu clase actual y la cuenta regresiva.</p>
          <Link href="/horario" className={buttonClasses("primary", "md", "mt-6")}>Configurar horario</Link>
        </Card>
        {panel}
      </>
    );
  }

  const blocks = toEngineBlocks(days);
  const engineExceptions = toEngineExceptions(exceptions);

  return (
    <>
      {sp.contrasena === "actualizada" && <Alert tone="success" className="mb-4">Tu contraseña se actualizó.</Alert>}
      <TodayView firstName={firstName} blocks={blocks} exceptions={engineExceptions} changes={changes} />
      <SaveOfflineSnapshot firstName={firstName} blocks={blocks} exceptions={engineExceptions} changes={changes} />
      {days.length === 0 && (
        <Link href="/horario" className={buttonClasses("secondary", "md", "mt-4 w-full")}>
          <CalendarPlus className="size-4" /> Agregar mis clases
        </Link>
      )}
      {panel}
    </>
  );
}
