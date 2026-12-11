"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { getProfile } from "@/lib/auth";
import { friendlyError } from "@/lib/errors";
import { dateSchema, timeSchema, uuidSchema } from "@/lib/validation";

const changeSchema = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("teacher_absent"),
    groupId: uuidSchema,
    date: dateSchema,
    startTime: timeSchema,
    endTime: timeSchema,
    title: z.string().trim().max(80).optional(),
  }),
  z.object({
    kind: z.literal("early_dismissal"),
    groupId: uuidSchema,
    date: dateSchema,
    startTime: timeSchema,
  }),
]);

export type ClassChangeInput = z.input<typeof changeSchema>;

/** "El profe no vino" o "Nos dejan ir antes". Sólo administradores. Avisa por push al grupo. */
export async function addClassChange(input: ClassChangeInput): Promise<{ error?: string }> {
  const profile = await getProfile();
  if (profile?.role !== "admin") return { error: "Sólo administradores." };
  const parsed = changeSchema.safeParse(input);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Datos inválidos." };
  const d = parsed.data;
  if (d.kind === "teacher_absent" && d.endTime <= d.startTime) return { error: "Horario inválido." };

  const supabase = await createClient();
  const { error } = await supabase.from("class_changes").insert({
    group_id: d.groupId,
    date: d.date,
    kind: d.kind,
    start_time: d.startTime,
    end_time: d.kind === "teacher_absent" ? d.endTime : null,
    title: d.kind === "teacher_absent" ? d.title || null : null,
    created_by: profile.id,
  });
  if (error) {
    if (error.code === "23505") {
      return { error: d.kind === "early_dismissal" ? "Ya hay una salida temprano ese día. Quítala primero para cambiar la hora." : "Esa clase ya está marcada." };
    }
    if (error.code === "42P01") return { error: "Falta correr el SQL de esta etapa en Supabase." };
    return { error: friendlyError(error, "No se pudo guardar el aviso.") };
  }
  revalidatePath("/inicio");
  return {};
}

export async function removeClassChange(id: string): Promise<{ error?: string }> {
  const profile = await getProfile();
  if (profile?.role !== "admin") return { error: "Sólo administradores." };
  const parsed = uuidSchema.safeParse(id);
  if (!parsed.success) return { error: "Aviso inválido." };
  const supabase = await createClient();
  const { error } = await supabase.from("class_changes").delete().eq("id", parsed.data);
  if (error) return { error: friendlyError(error, "No se pudo quitar el aviso.") };
  revalidatePath("/inicio");
  return {};
}
