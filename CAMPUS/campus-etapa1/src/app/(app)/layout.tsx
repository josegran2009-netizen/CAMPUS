import { requireOnboardedProfile } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { AppNav } from "@/components/nav/app-nav";

export default async function AppLayout({ children }: LayoutProps<"/">) {
  const { profile } = await requireOnboardedProfile();

  let groupLabel: string | null = null;
  if (profile.group_id) {
    const supabase = await createClient();
    const { data } = await supabase
      .from("groups")
      .select("name, semester:semesters(number)")
      .eq("id", profile.group_id)
      .maybeSingle();
    const g = data as unknown as { name: string; semester: { number: number } | null } | null;
    if (g) groupLabel = `${g.semester?.number ?? ""}° semestre · Grupo ${g.name}`;
  }

  return (
    <div className="min-h-dvh lg:pl-64">
      <AppNav isAdmin={profile.role === "admin"} name={profile.full_name} avatarUrl={profile.avatar_url} groupLabel={groupLabel} />
      <main className="pt-safe mx-auto w-full max-w-3xl px-4 pb-28 pt-6 sm:px-6 lg:pb-12 lg:pt-10">{children}</main>
    </div>
  );
}
