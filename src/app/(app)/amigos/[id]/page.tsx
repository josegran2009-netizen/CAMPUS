import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Cake, ChevronLeft, Lock, MessageCircle } from "lucide-react";
import { buttonClasses } from "@/components/ui/button";
import { requireOnboardedProfile } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { getPerson } from "@/lib/data/social";
import { getScheduleDays, getScheduleExceptions, toEngineBlocks, toEngineExceptions } from "@/lib/data/schedule";
import { uuidSchema } from "@/lib/validation";
import { formatBirthday } from "@/lib/birthday";
import { Avatar } from "@/components/ui/avatar";
import { Card } from "@/components/ui/card";
import { FriendButton } from "@/components/social/friend-button";
import { TodayView } from "@/components/schedule/today-view";
import { ScheduleEditor } from "@/components/schedule/schedule-editor";
import { OnlineBadge } from "@/components/social/online-badge";

export const metadata: Metadata = { title: "Perfil" };

export default async function Page({ params }: PageProps<"/amigos/[id]">) {
  const { user } = await requireOnboardedProfile();
  const { id } = await params;
  if (!uuidSchema.safeParse(id).success) notFound();
  const supabase = await createClient();
  // En paralelo: el perfil y el horario compartido (la función devuelve null si no hay permiso).
  const [person, shared] = await Promise.all([getPerson(user.id, id), supabase.rpc("friend_schedule_id", { target: id })]);
  if (!person) notFound();

  const isFriend = person.relation === "friends";
  const schedule = isFriend && typeof shared.data === "string" ? { id: shared.data } : null;
  const [days, exceptions] = schedule
    ? await Promise.all([getScheduleDays(schedule.id), getScheduleExceptions(schedule.id, person.campus_id)])
    : [[], []];
  const firstName = person.full_name.split(" ")[0] || "Tu amigo";

  return (
    <>
      <Link href="/amigos" className="mb-4 inline-flex items-center gap-1 text-sm text-muted hover:text-fg">
        <ChevronLeft className="size-4" /> Amigos
      </Link>

      <Card className="mb-6 flex flex-col items-center gap-3 p-6 text-center animate-fade-up sm:flex-row sm:text-left">
        <Avatar name={person.full_name} src={person.avatar_url} size={72} />
        <div className="min-w-0 flex-1">
          <h1 className="text-xl font-semibold">{person.full_name || "Estudiante"}</h1>
          <p className="text-sm text-muted">{person.groupLabel ?? "Sin grupo"}</p>
          <div className="mt-1.5 flex flex-wrap justify-center gap-x-4 gap-y-1 text-[13px] text-muted sm:justify-start">
            {isFriend && <OnlineBadge id={person.id} />}
            {person.birthday_md && (
              <span className="inline-flex items-center gap-1.5"><Cake className="size-3.5 text-warning" />{formatBirthday(person.birthday_md)}</span>
            )}
          </div>
        </div>
        {isFriend && (
          <Link href={`/mensajes/${person.id}`} className={buttonClasses("primary", "sm")}>
            <MessageCircle className="size-4" /> Mensaje
          </Link>
        )}
        {person.relation !== "self" && (
          <FriendButton personId={person.id} relation={person.relation} friendshipId={person.friendshipId} name={person.full_name} />
        )}
      </Card>

      {schedule ? (
        <div className="flex flex-col gap-8">
          <TodayView
            blocks={toEngineBlocks(days)}
            exceptions={toEngineExceptions(exceptions)}
            heading={<h2 className="px-1 text-[15px] font-semibold">¿Qué está haciendo {firstName}?</h2>}
          />
          <section>
            <h2 className="mb-3 px-1 text-[15px] font-semibold">Horario semanal</h2>
            <ScheduleEditor scheduleId={schedule.id} editable={false} days={days} exceptions={exceptions} subjects={[]} teachers={[]} />
          </section>
        </div>
      ) : (
        <Card className="flex flex-col items-center gap-2 p-8 text-center text-sm text-muted">
          <Lock className="size-6" aria-hidden />
          {person.relation === "self"
            ? "Así te ven los demás. Tu horario está en la sección Horario."
            : isFriend
              ? `${firstName} no ha compartido su horario con sus amigos.`
              : `Cuando ${firstName} acepte tu solicitud, podrás ver su horario si decide compartirlo.`}
        </Card>
      )}
    </>
  );
}
