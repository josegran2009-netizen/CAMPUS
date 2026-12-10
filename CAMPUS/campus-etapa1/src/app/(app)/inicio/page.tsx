import type { Metadata } from "next";
import Link from "next/link";
import { CalendarPlus } from "lucide-react";
import { requireOnboardedProfile } from "@/lib/auth";
import { getScheduleDays, getScheduleExceptions, toEngineBlocks, toEngineExceptions } from "@/lib/data/schedule";
import { TodayView } from "@/components/schedule/today-view";
import { Card } from "@/components/ui/card";
import { Alert } from "@/components/ui/alert";
import { buttonClasses } from "@/components/ui/button";

export const metadata: Metadata = { title: "Inicio" };

export default async function Page({ searchParams }: PageProps<"/inicio">) {
  const { profile } = await requireOnboardedProfile();
  const sp = await searchParams;
  const firstName = profile.full_name.split(" ")[0] ?? "";

  if (!profile.active_schedule_id) {
    return (
      <Card className="p-8 text-center animate-fade-up">
        <CalendarPlus className="mx-auto size-10 text-brand-300" aria-hidden />
        <h1 className="mt-4 text-xl font-semibold">Aún no tienes un horario</h1>
        <p className="mt-2 text-sm text-muted">Configúralo para ver tu clase actual y la cuenta regresiva.</p>
        <Link href="/horario" className={buttonClasses("primary", "md", "mt-6")}>Configurar horario</Link>
      </Card>
    );
  }

  const [days, exceptions] = await Promise.all([
    getScheduleDays(profile.active_schedule_id),
    getScheduleExceptions(profile.active_schedule_id, profile.campus_id),
  ]);

  return (
    <>
      {sp.contrasena === "actualizada" && <Alert tone="success" className="mb-4">Tu contraseña se actualizó.</Alert>}
      <TodayView firstName={firstName} blocks={toEngineBlocks(days)} exceptions={toEngineExceptions(exceptions)} />
      {days.length === 0 && (
        <Link href="/horario" className={buttonClasses("secondary", "md", "mt-4 w-full")}>
          <CalendarPlus className="size-4" /> Agregar mis clases
        </Link>
      )}
    </>
  );
}
