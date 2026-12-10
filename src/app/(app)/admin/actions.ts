"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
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
