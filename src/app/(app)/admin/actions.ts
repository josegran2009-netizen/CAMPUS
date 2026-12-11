"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getProfile } from "@/lib/auth";
import { friendlyError } from "@/lib/errors";
import { fieldErrors, uuidSchema } from "@/lib/validation";
import type { ActionState } from "@/lib/types";

const text = (min: number, max: number, msg: string) => z.string().trim().min(min, { error: msg }).max(max, { error: `Máximo ${max} caracteres` });
const optional = (max: number) => z.string().trim().max(max).optional().transform((v) => v || null);

const schemas = {
  school: z.object({ name: text(2, 120, "Escribe el nombre"), short_name: optional(20) }),
  campus: z.object({ school_id: uuidSchema, name: text(2, 120, "Escribe el nombre"), city: optional(80), state: optional(80) }),
  semester: z.object({ campus_id: uuidSchema, number: z.coerce.number().int().min(1, { error: "1 a 12" }).max(12, { error: "1 a 12" }), name: text(1, 60, "Escribe el nombre") }),
  group: z.object({ semester_id: uuidSchema, name: text(1, 20, "Escribe el nombre"), shift: z.enum(["matutino", "vespertino", "nocturno", "mixto"]) }),
} as const;

const tables = { school: "schools", campus: "campuses", semester: "semesters", group: "groups" } as const;

export async function createCatalogItem(kind: keyof typeof schemas, formData: FormData): Promise<ActionState> {
  const profile = await getProfile();
  if (profile?.role !== "admin") return { error: "Sólo administradores." };
  const schema = schemas[kind];
  if (!schema) return { error: "Tipo inválido." };
  const parsed = schema.safeParse(Object.fromEntries([...formData.entries()].filter(([, v]) => v !== "")));
  if (!parsed.success) return { fieldErrors: fieldErrors(parsed.error), error: "Revisa los campos." };

  const supabase = await createClient();
  const { error } = await supabase.from(tables[kind]).insert(parsed.data as Record<string, unknown>).select("id").single();
  if (error) return { error: friendlyError(error, "No se pudo guardar.") };
  revalidatePath("/admin");
  return { ok: true, message: "Guardado" };
}

const bulkSchema = z
  .object({
    school_id: uuidSchema,
    from: z.coerce.number().int().min(1, { error: "Mínimo 1" }).max(200),
    to: z.coerce.number().int().min(1).max(200, { error: "Máximo 200" }),
    semesters: z.coerce.number().int().min(0).max(12),
  })
  .refine((d) => d.to >= d.from, { path: ["to"], error: "Debe ser mayor o igual al inicial" })
  .refine((d) => d.to - d.from < 100, { path: ["to"], error: "Máximo 100 a la vez" });

const ORDINAL = ["", "Primer", "Segundo", "Tercer", "Cuarto", "Quinto", "Sexto", "Séptimo", "Octavo", "Noveno", "Décimo", "Undécimo", "Duodécimo"];

/** Crea "Bachillerato N" del número inicial al final, cada uno con sus semestres. No duplica los existentes. */
export async function createBachilleratos(formData: FormData): Promise<ActionState> {
  const profile = await getProfile();
  if (profile?.role !== "admin") return { error: "Sólo administradores." };
  const parsed = bulkSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { fieldErrors: fieldErrors(parsed.error), error: "Revisa los números." };
  const { school_id, from, to, semesters } = parsed.data;

  const supabase = await createClient();
  const names = Array.from({ length: to - from + 1 }, (_, i) => `Bachillerato ${from + i}`);
  const { error } = await supabase
    .from("campuses")
    .upsert(names.map((name) => ({ school_id, name })), { onConflict: "school_id,name", ignoreDuplicates: true });
  if (error) return { error: friendlyError(error, "No se pudieron crear los bachilleratos.") };

  if (semesters > 0) {
    const { data: campuses, error: readError } = await supabase.from("campuses").select("id").eq("school_id", school_id).in("name", names);
    if (readError) return { error: friendlyError(readError) };
    const rows = (campuses ?? []).flatMap((c) =>
      Array.from({ length: semesters }, (_, i) => ({ campus_id: c.id, number: i + 1, name: `${ORDINAL[i + 1]} semestre` })),
    );
    const { error: semError } = await supabase.from("semesters").upsert(rows, { onConflict: "campus_id,number", ignoreDuplicates: true });
    if (semError) return { error: friendlyError(semError, "Se crearon los bachilleratos, pero no sus semestres.") };
  }
  revalidatePath("/admin");
  return { ok: true, message: `Listo: Bachillerato ${from} al ${to}.` };
}

/**
 * Borra la cuenta de un usuario para siempre: su perfil, horario personal,
 * amistades, mensajes y foto. No se puede deshacer.
 * No permite borrarte a ti mismo ni a otro administrador.
 */
export async function deleteUserAccount(userId: string): Promise<{ error?: string; ok?: boolean }> {
  const profile = await getProfile();
  if (profile?.role !== "admin") return { error: "Sólo administradores." };
  const parsed = uuidSchema.safeParse(userId);
  if (!parsed.success) return { error: "Usuario inválido." };
  const id = parsed.data;
  if (id === profile.id) return { error: "No puedes borrar tu propia cuenta desde aquí." };

  let admin;
  try {
    admin = createAdminClient();
  } catch {
    return { error: "Falta la variable SUPABASE_SERVICE_ROLE_KEY en Vercel." };
  }

  const { data: target, error: readError } = await admin.from("profiles").select("id, role").eq("id", id).maybeSingle();
  if (readError) return { error: friendlyError(readError, "No se pudo revisar el usuario.") };
  if (target?.role === "admin") return { error: "No se puede borrar a otro administrador. Quítale el rol primero en Supabase." };

  // Foto de perfil (Storage no se borra solo con la cuenta).
  const { data: files } = await admin.storage.from("avatars").list(id);
  if (files?.length) await admin.storage.from("avatars").remove(files.map((f) => `${id}/${f.name}`));

  const { error } = await admin.auth.admin.deleteUser(id);
  if (error) return { error: friendlyError(error, "No se pudo borrar la cuenta.") };
  revalidatePath("/admin/usuarios");
  return { ok: true };
}
