import type { Metadata } from "next";
import Link from "next/link";
import { ChevronRight, KeyRound, LogOut, School } from "lucide-react";
import { requireOnboardedProfile } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { restartOnboarding } from "./actions";
import { PageHeader } from "@/components/ui/page-header";
import { Card } from "@/components/ui/card";
import { AvatarUpload } from "@/components/profile/avatar-upload";
import { ProfileForm } from "@/components/profile/profile-form";
import { NotificationSettings } from "@/components/profile/notification-settings";
import { ThemeSwitcher } from "@/components/profile/theme-switcher";

export const metadata: Metadata = { title: "Perfil" };

const ROLE_LABEL = { student: "Estudiante", teacher: "Profesor", admin: "Administrador" } as const;

export default async function Page() {
  const { user, profile } = await requireOnboardedProfile();
  const supabase = await createClient();

  let schoolLine = "Sin escuela asignada";
  if (profile.group_id) {
    const { data } = await supabase
      .from("groups")
      .select("name, semester:semesters(name, campus:campuses(name, school:schools(name, short_name)))")
      .eq("id", profile.group_id)
      .maybeSingle();
    const g = data as unknown as {
      name: string;
      semester: { name: string; campus: { name: string; school: { name: string; short_name: string | null } | null } | null } | null;
    } | null;
    if (g) {
      const school = g.semester?.campus?.school;
      schoolLine = [school?.short_name ?? school?.name, g.semester?.campus?.name, g.semester?.name, `Grupo ${g.name}`].filter(Boolean).join(" · ");
    }
  }

  return (
    <>
      <PageHeader eyebrow={ROLE_LABEL[profile.role]} title="Mi perfil" />
      <div className="flex flex-col gap-4">
        <Card className="p-5 animate-fade-up">
          <AvatarUpload userId={user.id} name={profile.full_name} url={profile.avatar_url} />
        </Card>

        <Card className="p-5 animate-fade-up [animation-delay:40ms]">
          <ProfileForm profile={profile} email={user.email} />
        </Card>

        <Card className="p-5 animate-fade-up [animation-delay:50ms]">
          <ThemeSwitcher />
        </Card>

        <Card className="p-5 animate-fade-up [animation-delay:60ms]">
          <NotificationSettings
            initial={{
              notify_classes: profile.notify_classes,
              notify_minutes_before: profile.notify_minutes_before,
              notify_friends: profile.notify_friends,
              notify_messages: profile.notify_messages,
            }}
          />
        </Card>

        <Card className="divide-y divide-line animate-fade-up [animation-delay:80ms]">
          <form action={restartOnboarding}>
            <button type="submit" className="flex w-full items-center gap-3 p-4 text-left hover:bg-hover">
              <School className="size-5 text-brand-300" aria-hidden />
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-medium">Escuela y grupo</span>
                <span className="block truncate text-[12px] text-muted">{schoolLine}</span>
              </span>
              <span className="text-[13px] text-brand-300">Cambiar</span>
            </button>
          </form>
          <Link href="/restablecer" className="flex items-center gap-3 p-4 hover:bg-hover">
            <KeyRound className="size-5 text-brand-300" aria-hidden />
            <span className="flex-1 text-sm font-medium">Cambiar contraseña</span>
            <ChevronRight className="size-4 text-subtle" aria-hidden />
          </Link>
          <form action="/auth/salir" method="post">
            <button type="submit" className="flex w-full items-center gap-3 p-4 text-left text-danger hover:bg-danger/5">
              <LogOut className="size-5" aria-hidden />
              <span className="text-sm font-medium">Cerrar sesión</span>
            </button>
          </form>
        </Card>
      </div>
    </>
  );
}
