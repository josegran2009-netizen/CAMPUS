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
