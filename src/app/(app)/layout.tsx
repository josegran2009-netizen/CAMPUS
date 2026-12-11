import { requireOnboardedProfile } from "@/lib/auth";
import { AppNav } from "@/components/nav/app-nav";
import { PresenceProvider } from "@/components/realtime/presence";
import { getNavInfo } from "@/lib/data/social";

export default async function AppLayout({ children }: LayoutProps<"/">) {
  // Perfil y datos de navegación en paralelo (grupo y contadores en una sola consulta).
  const [{ user, profile }, nav] = await Promise.all([requireOnboardedProfile(), getNavInfo()]);

  return (
    <PresenceProvider userId={user.id}>
      <div className="min-h-dvh lg:pl-64">
        <AppNav
          isAdmin={profile.role === "admin"}
          name={profile.full_name}
          avatarUrl={profile.avatar_url}
          groupLabel={nav.groupLabel}
          badges={{ "/amigos": nav.pendingRequests, "/mensajes": nav.unreadMessages }}
        />
        <main className="pt-safe mx-auto w-full max-w-3xl px-4 pb-28 pt-6 sm:px-6 lg:pb-12 lg:pt-10">{children}</main>
      </div>
    </PresenceProvider>
  );
}
