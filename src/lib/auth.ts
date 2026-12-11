import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import type { Profile } from "@/lib/types";

const PROFILE_COLUMNS =
  "id, full_name, avatar_url, school_id, campus_id, semester_id, group_id, shift, birthday, show_birthday, schedule_visibility, discoverable, role, active_schedule_id, onboarding_completed_at, notify_classes, notify_minutes_before, notify_friends, notify_messages";

/** Usuario autenticado (verificado con getClaims) o null. */
export const getSessionUser = cache(async () => {
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getClaims();
  if (error || !data?.claims?.sub) return null;
  return { id: data.claims.sub as string, email: (data.claims.email as string | undefined) ?? null };
});

export const getProfile = cache(async (): Promise<Profile | null> => {
  const user = await getSessionUser();
  if (!user) return null;
  const supabase = await createClient();
  const { data, error } = await supabase.from("profiles").select(PROFILE_COLUMNS).eq("id", user.id).maybeSingle();
  if (error) throw new Error(`No se pudo cargar tu perfil: ${error.message}`);
  return (data as Profile | null) ?? null;
});

/** Exige sesión. */
export async function requireUser() {
  const user = await getSessionUser();
  if (!user) redirect("/entrar");
  return user;
}

/** Exige sesión y onboarding completo. */
export async function requireOnboardedProfile() {
  const user = await requireUser();
  const profile = await getProfile();
  if (!profile) redirect("/entrar");
  if (!profile.onboarding_completed_at) redirect("/bienvenida");
  return { user, profile };
}

export async function requireAdmin() {
  const ctx = await requireOnboardedProfile();
  if (ctx.profile.role !== "admin") redirect("/inicio");
  return ctx;
}
