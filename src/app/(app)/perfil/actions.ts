"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { getSessionUser } from "@/lib/auth";
import { friendlyError } from "@/lib/errors";
import { dateSchema, fieldErrors, fullNameSchema } from "@/lib/validation";
import { getSupabaseEnv } from "@/lib/env";
import type { ActionState } from "@/lib/types";

const profileSchema = z.object({
  full_name: fullNameSchema,
  shift: z.enum(["matutino", "vespertino", "nocturno", "mixto"]).optional(),
  birthday: dateSchema
    .optional()
    .refine((v) => !v || (v >= "1900-01-01" && v <= new Date().toISOString().slice(0, 10)), { error: "Fecha inválida" }),
  show_birthday: z.literal("on").optional(),
  discoverable: z.literal("on").optional(),
  schedule_visibility: z.enum(["private", "friends"]),
});

export async function updateProfile(_: ActionState, formData: FormData): Promise<ActionState> {
  const user = await getSessionUser();
  if (!user) redirect("/entrar");
  const parsed = profileSchema.safeParse(Object.fromEntries([...formData.entries()].filter(([, v]) => v !== "")));
  if (!parsed.success) return { fieldErrors: fieldErrors(parsed.error), error: "Revisa los campos marcados." };
  const d = parsed.data;

  const supabase = await createClient();
  const { error } = await supabase
    .from("profiles")
    .update({
      full_name: d.full_name,
      shift: d.shift ?? null,
      birthday: d.birthday ?? null,
      show_birthday: d.show_birthday === "on",
      discoverable: d.discoverable === "on",
      schedule_visibility: d.schedule_visibility,
    })
    .eq("id", user.id);
  if (error) return { error: friendlyError(error, "No se pudo guardar tu perfil.") };
  revalidatePath("/", "layout");
  return { ok: true, message: "Perfil actualizado" };
}

/** Guarda la URL pública de la foto ya subida a Storage (sólo de la carpeta propia). */
export async function updateAvatar(url: string | null): Promise<ActionState> {
  const user = await getSessionUser();
  if (!user) return { error: "Tu sesión expiró." };
  if (url !== null) {
    const prefix = `${getSupabaseEnv().url}/storage/v1/object/public/avatars/${user.id}/`;
    if (typeof url !== "string" || !url.startsWith(prefix) || url.length > 500) return { error: "Imagen inválida." };
  }
  const supabase = await createClient();
  const { error } = await supabase.from("profiles").update({ avatar_url: url }).eq("id", user.id);
  if (error) return { error: friendlyError(error) };
  revalidatePath("/", "layout");
  return { ok: true };
}

/** Permite volver a elegir escuela, grupo y horario. */
export async function restartOnboarding(): Promise<void> {
  const user = await getSessionUser();
  if (!user) redirect("/entrar");
  const supabase = await createClient();
  await supabase.from("profiles").update({ onboarding_completed_at: null }).eq("id", user.id);
  redirect("/bienvenida");
}

const prefsSchema = z.object({
  notify_classes: z.boolean(),
  notify_minutes_before: z.number().int().min(1).max(60),
  notify_friends: z.boolean(),
  notify_messages: z.boolean(),
});

export async function updateNotificationPrefs(prefs: z.infer<typeof prefsSchema>): Promise<ActionState> {
  const user = await getSessionUser();
  if (!user) return { error: "Tu sesión expiró." };
  const parsed = prefsSchema.safeParse(prefs);
  if (!parsed.success) return { error: "Preferencias inválidas." };
  const supabase = await createClient();
  const { error } = await supabase.from("profiles").update(parsed.data).eq("id", user.id);
  if (error) return { error: friendlyError(error) };
  revalidatePath("/perfil");
  return { ok: true };
}

const subscriptionSchema = z.object({
  endpoint: z.url().startsWith("https://").max(1000),
  keys: z.object({ p256dh: z.string().min(1).max(200), auth: z.string().min(1).max(100) }),
});

export async function savePushSubscription(sub: unknown, userAgent: string): Promise<ActionState> {
  const user = await getSessionUser();
  if (!user) return { error: "Tu sesión expiró." };
  const parsed = subscriptionSchema.safeParse(sub);
  if (!parsed.success) return { error: "La suscripción del navegador no es válida." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("register_push_subscription", {
    p_endpoint: parsed.data.endpoint,
    p_p256dh: parsed.data.keys.p256dh,
    p_auth: parsed.data.keys.auth,
    p_user_agent: userAgent.slice(0, 300),
  });
  if (error) return { error: friendlyError(error, "No se pudo activar en este dispositivo.") };
  return { ok: true };
}

export async function deletePushSubscription(endpoint: string): Promise<ActionState> {
  const user = await getSessionUser();
  if (!user) return { error: "Tu sesión expiró." };
  const supabase = await createClient();
  const { error } = await supabase.from("push_subscriptions").delete().eq("endpoint", endpoint).eq("user_id", user.id);
  if (error) return { error: friendlyError(error) };
  return { ok: true };
}

/** Envía una notificación de prueba a los dispositivos del usuario actual. */
export async function sendTestPush(): Promise<ActionState> {
  const user = await getSessionUser();
  if (!user) return { error: "Tu sesión expiró." };
  try {
    const { sendPushItems } = await import("@/lib/push/send");
    const res = await sendPushItems([
      { user_id: user.id, title: "¡Notificaciones activadas!", body: "Así te avisaremos de tu próxima clase.", url: "/inicio", tag: "test" },
    ]);
    if (res.sent === 0) return { error: "No se pudo entregar. Vuelve a activar las notificaciones en este dispositivo." };
    return { ok: true, message: "Enviada. Debería aparecer en unos segundos." };
  } catch (err) {
    return { error: `Las notificaciones aún no están configuradas en el servidor (${(err as Error).message}).` };
  }
}
