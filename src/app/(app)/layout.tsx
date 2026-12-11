import { requireOnboardedProfile } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { AppNav } from "@/components/nav/app-nav";
import { PresenceProvider } from "@/components/realtime/presence";
import { countIncomingRequests } from "@/lib/data/social";
import { countUnreadMessages } from "@/lib/data/messages";

export default async function AppLayout({ children }: LayoutProps<"/">) {
  const { user, profile } = await requireOnboardedProfile();
  const [pendingRequests, unreadMessages] = await Promise.all([countIncomingRequests(user.id), countUnreadMessages(user.id)]);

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
    <PresenceProvider userId={user.id}>
      <div className="min-h-dvh lg:pl-64">
        <AppNav
          isAdmin={profile.role === "admin"}
          name={profile.full_name}
          avatarUrl={profile.avatar_url}
          groupLabel={groupLabel}
          badges={{ "/amigos": pendingRequests, "/mensajes": unreadMessages }}
        />
        <main className="pt-safe mx-auto w-full max-w-3xl px-4 pb-28 pt-6 sm:px-6 lg:pb-12 lg:pt-10">{children}</main>
      </div>
    </PresenceProvider>
  );
}
