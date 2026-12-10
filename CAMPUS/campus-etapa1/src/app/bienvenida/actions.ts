"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { getSessionUser } from "@/lib/auth";
import { friendlyError } from "@/lib/errors";
import { fieldErrors, uuidSchema } from "@/lib/validation";
import type { ActionState } from "@/lib/types";

const schema = z
  .object({
    group_id: uuidSchema.optional(),
    shift: z.enum(["matutino", "vespertino", "nocturno", "mixto"], { error: "Elige tu turno" }),
    mode: z.enum(["official", "clone", "scratch"], { error: "Elige cómo configurar tu horario" }),
  })
  .refine((d) => d.mode === "scratch" || d.group_id, { path: ["mode"], error: "Para usar el horario oficial selecciona tu grupo" });

export async function completeOnboarding(_: ActionState, formData: FormData): Promise<ActionState> {
  const user = await getSessionUser();
  if (!user) redirect("/entrar");

  const parsed = schema.safeParse({
    group_id: formData.get("group_id") || undefined,
    shift: formData.get("shift"),
    mode: formData.get("mode"),
  });
  if (!parsed.success) return { fieldErrors: fieldErrors(parsed.error), error: "Revisa los datos seleccionados." };
  const { group_id, shift, mode } = parsed.data;
  const supabase = await createClient();

  // 1. Grupo y turno (el trigger deriva semestre, plantel y escuela).
  const { error: groupError } = await supabase
    .from("profiles")
    .update({ group_id: group_id ?? null, shift, active_schedule_id: null })
    .eq("id", user.id);
  if (groupError) return { error: friendlyError(groupError, "No se pudo guardar tu grupo.") };

  // 2. Horario activo.
  let scheduleId: string | null = null;
  if (mode === "official" || mode === "clone") {
    const { data: official, error } = await supabase.from("schedules").select("id").eq("group_id", group_id!).maybeSingle();
    if (error) return { error: friendlyError(error) };
    if (!official) return { error: "Tu grupo todavía no tiene horario oficial. Crea el tuyo desde cero." };
    if (mode === "official") {
      scheduleId = official.id;
    } else {
      const { data: cloned, error: cloneError } = await supabase.rpc("clone_schedule", { source: official.id, new_name: "Mi horario" });
      if (cloneError) return { error: friendlyError(cloneError, "No se pudo copiar el horario.") };
      scheduleId = cloned as string;
    }
  } else {
    // Reutiliza un horario personal existente si ya lo había creado antes.
    const { data: existing } = await supabase.from("schedules").select("id").eq("owner_id", user.id).limit(1).maybeSingle();
    if (existing) {
      scheduleId = existing.id;
    } else {
      const { data: created, error } = await supabase
        .from("schedules")
        .insert({ owner_id: user.id, name: "Mi horario" })
        .select("id")
        .single();
      if (error) return { error: friendlyError(error, "No se pudo crear tu horario.") };
      scheduleId = created.id;
    }
  }

  const { error: finishError } = await supabase
    .from("profiles")
    .update({ active_schedule_id: scheduleId, onboarding_completed_at: new Date().toISOString() })
    .eq("id", user.id);
  if (finishError) return { error: friendlyError(finishError, "No se pudo terminar la configuración.") };

  redirect(mode === "official" ? "/inicio" : "/horario?configurar=1");
}
