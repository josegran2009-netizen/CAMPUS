"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { getProfile, getSessionUser } from "@/lib/auth";
import { friendlyError } from "@/lib/errors";
import { colorSchema, dateSchema, fieldErrors, timeSchema, uuidSchema } from "@/lib/validation";
import type { ActionState } from "@/lib/types";

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max, { error: `Máximo ${max} caracteres` })
    .optional()
    .transform((v) => (v ? v : null));

const blockSchema = z
  .object({
    id: uuidSchema.optional(),
    schedule_id: uuidSchema,
    applies: z.enum(["weekday", "date"]),
    weekday: z.coerce.number().int().min(1).max(7).optional(),
    specific_date: dateSchema.optional(),
    start_time: timeSchema,
    end_time: timeSchema,
    kind: z.enum(["class", "break"]),
    subject_id: z.string().optional(),
    new_subject_name: optionalText(80),
    new_subject_color: colorSchema.optional(),
    teacher_id: z.string().optional(),
    new_teacher_name: optionalText(100),
    room: optionalText(40),
    label: optionalText(60),
  })
  .refine((d) => d.end_time > d.start_time, { path: ["end_time"], error: "La hora de fin debe ser posterior al inicio" })
  .refine((d) => (d.applies === "weekday" ? d.weekday : d.specific_date), { path: ["weekday"], error: "Indica el día" })
  .refine((d) => d.kind === "break" || (d.subject_id && d.subject_id !== "new") || d.new_subject_name, {
    path: ["subject_id"],
    error: "Elige o escribe la materia",
  });

function revalidateSchedule() {
  revalidatePath("/horario");
  revalidatePath("/inicio");
  revalidatePath("/admin", "layout");
}

/** Plantel al que pertenece un horario oficial (para materias y profesores oficiales). */
async function campusForSchedule(supabase: Awaited<ReturnType<typeof createClient>>, scheduleId: string) {
  const { data: schedule, error } = await supabase.from("schedules").select("id, group_id, owner_id").eq("id", scheduleId).maybeSingle();
  if (error || !schedule) return { schedule: null, campusId: null };
  if (!schedule.group_id) return { schedule, campusId: null };
  const { data: group } = await supabase.from("groups").select("semester:semesters(campus_id)").eq("id", schedule.group_id).maybeSingle();
  const campusId = (group as unknown as { semester: { campus_id: string } | null } | null)?.semester?.campus_id ?? null;
  return { schedule, campusId };
}

export async function saveBlock(formData: FormData): Promise<ActionState> {
  const user = await getSessionUser();
  if (!user) return { error: "Tu sesión expiró. Vuelve a iniciar sesión." };

  const raw = Object.fromEntries([...formData.entries()].filter(([, v]) => v !== ""));
  const parsed = blockSchema.safeParse(raw);
  if (!parsed.success) return { fieldErrors: fieldErrors(parsed.error), error: "Revisa los campos marcados." };
  const d = parsed.data;

  const supabase = await createClient();
  const { schedule, campusId } = await campusForSchedule(supabase, d.schedule_id);
  if (!schedule) return { error: "No encontramos este horario." };
  const scope = schedule.group_id ? { campus_id: campusId } : { owner_id: user.id };
  if (schedule.group_id && !campusId) return { error: "El grupo de este horario no tiene plantel asignado." };

  let subjectId: string | null = null;
  let teacherId: string | null = null;
  if (d.kind === "class") {
    if (d.new_subject_name) {
      const { data, error } = await supabase
        .from("subjects")
        .insert({ ...scope, name: d.new_subject_name, color: d.new_subject_color ?? "#7C5CFF" })
        .select("id")
        .single();
      if (error) return { error: friendlyError(error, "No se pudo crear la materia.") };
      subjectId = data.id;
    } else {
      const ok = uuidSchema.safeParse(d.subject_id);
      if (!ok.success) return { fieldErrors: { subject_id: "Elige la materia" } };
      subjectId = ok.data;
    }
    if (d.new_teacher_name) {
      const { data, error } = await supabase.from("teachers").insert({ ...scope, full_name: d.new_teacher_name }).select("id").single();
      if (error) return { error: friendlyError(error, "No se pudo registrar al profesor.") };
      teacherId = data.id;
    } else if (d.teacher_id && d.teacher_id !== "new") {
      const ok = uuidSchema.safeParse(d.teacher_id);
      if (!ok.success) return { fieldErrors: { teacher_id: "Profesor inválido" } };
      teacherId = ok.data;
    }
  }

  const row = {
    schedule_id: d.schedule_id,
    weekday: d.applies === "weekday" ? d.weekday! : null,
    specific_date: d.applies === "date" ? d.specific_date! : null,
    start_time: d.start_time,
    end_time: d.end_time,
    kind: d.kind,
    subject_id: subjectId,
    teacher_id: teacherId,
    room: d.kind === "class" ? d.room : null,
    label: d.kind === "break" ? (d.label ?? "Receso") : null,
  };

  const { error } = d.id
    ? await supabase.from("schedule_days").update(row).eq("id", d.id).eq("schedule_id", d.schedule_id).select("id").single()
    : await supabase.from("schedule_days").insert(row).select("id").single();
  if (error) {
    if (error.code === "PGRST116") return { error: "No tienes permiso para modificar este horario." };
    return { error: friendlyError(error, "No se pudo guardar el bloque.") };
  }

  revalidateSchedule();
  return { ok: true, message: d.id ? "Bloque actualizado" : "Bloque agregado" };
}

export async function deleteBlock(id: string): Promise<ActionState> {
  const parsed = uuidSchema.safeParse(id);
  if (!parsed.success) return { error: "Bloque inválido." };
  const supabase = await createClient();
  const { data, error } = await supabase.from("schedule_days").delete().eq("id", parsed.data).select("id");
  if (error) return { error: friendlyError(error, "No se pudo eliminar.") };
  if (!data?.length) return { error: "No tienes permiso para eliminar este bloque." };
  revalidateSchedule();
  return { ok: true };
}

const exceptionSchema = z.object({
  schedule_id: uuidSchema,
  date: dateSchema,
  kind: z.enum(["no_classes", "special"]),
  note: optionalText(120),
});

export async function saveException(formData: FormData): Promise<ActionState> {
  const parsed = exceptionSchema.safeParse(Object.fromEntries([...formData.entries()].filter(([, v]) => v !== "")));
  if (!parsed.success) return { fieldErrors: fieldErrors(parsed.error), error: "Revisa los campos." };
  const supabase = await createClient();
  const { schedule_id, date, kind, note } = parsed.data;
  const { data: existing, error: readError } = await supabase
    .from("schedule_exceptions")
    .select("id")
    .eq("schedule_id", schedule_id)
    .eq("date", date)
    .maybeSingle();
  if (readError) return { error: friendlyError(readError) };
  const { error } = existing
    ? await supabase.from("schedule_exceptions").update({ kind, note }).eq("id", existing.id).select("id").single()
    : await supabase.from("schedule_exceptions").insert({ schedule_id, date, kind, note }).select("id").single();
  if (error) return { error: friendlyError(error, "No se pudo guardar el día.") };
  revalidateSchedule();
  return { ok: true, message: "Día guardado" };
}

export async function deleteException(id: string): Promise<ActionState> {
  const parsed = uuidSchema.safeParse(id);
  if (!parsed.success) return { error: "Registro inválido." };
  const supabase = await createClient();
  const { data, error } = await supabase.from("schedule_exceptions").delete().eq("id", parsed.data).select("id");
  if (error) return { error: friendlyError(error) };
  if (!data?.length) return { error: "No tienes permiso para eliminar este día." };
  revalidateSchedule();
  return { ok: true };
}

/** Copia el horario oficial del grupo como horario personal y lo activa. */
export async function personalizeOfficial(): Promise<ActionState> {
  const profile = await getProfile();
  if (!profile?.group_id) return { error: "No tienes un grupo asignado." };
  const supabase = await createClient();
  const { data: official } = await supabase.from("schedules").select("id").eq("group_id", profile.group_id).maybeSingle();
  if (!official) return { error: "Tu grupo no tiene horario oficial." };
  const { data: id, error } = await supabase.rpc("clone_schedule", { source: official.id, new_name: "Mi horario" });
  if (error) return { error: friendlyError(error, "No se pudo copiar el horario.") };
  const { error: e2 } = await supabase.from("profiles").update({ active_schedule_id: id as string }).eq("id", profile.id);
  if (e2) return { error: friendlyError(e2) };
  revalidateSchedule();
  return { ok: true, message: "Ahora tienes tu propia copia del horario." };
}

/** Cambia entre el horario oficial del grupo y el personal. */
export async function switchActiveSchedule(target: "official" | "personal"): Promise<ActionState> {
  const profile = await getProfile();
  if (!profile) return { error: "Tu sesión expiró." };
  const supabase = await createClient();
  let id: string | null = null;
  if (target === "official") {
    if (!profile.group_id) return { error: "No tienes un grupo asignado." };
    const { data } = await supabase.from("schedules").select("id").eq("group_id", profile.group_id).maybeSingle();
    id = data?.id ?? null;
    if (!id) return { error: "Tu grupo no tiene horario oficial." };
  } else {
    const { data } = await supabase.from("schedules").select("id").eq("owner_id", profile.id).order("created_at").limit(1).maybeSingle();
    if (data) id = data.id;
    else {
      const { data: created, error } = await supabase.from("schedules").insert({ owner_id: profile.id, name: "Mi horario" }).select("id").single();
      if (error) return { error: friendlyError(error) };
      id = created.id;
    }
  }
  const { error } = await supabase.from("profiles").update({ active_schedule_id: id }).eq("id", profile.id);
  if (error) return { error: friendlyError(error) };
  revalidateSchedule();
  return { ok: true };
}
