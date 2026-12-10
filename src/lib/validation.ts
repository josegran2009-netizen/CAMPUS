import { z } from "zod";

export const emailSchema = z.string().trim().toLowerCase().max(254).pipe(z.email({ error: "Escribe un correo válido" }));

export const passwordSchema = z
  .string()
  .min(8, { error: "Mínimo 8 caracteres" })
  .max(72, { error: "Máximo 72 caracteres" })
  .regex(/[A-Za-zÁÉÍÓÚÜÑáéíóúüñ]/, { error: "Incluye al menos una letra" })
  .regex(/\d/, { error: "Incluye al menos un número" });

export const fullNameSchema = z
  .string()
  .trim()
  .min(2, { error: "Escribe tu nombre" })
  .max(80, { error: "Máximo 80 caracteres" });

export const uuidSchema = z.uuid({ error: "Selección inválida" });

export const timeSchema = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/, { error: "Hora inválida" });
export const dateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, { error: "Fecha inválida" });
export const colorSchema = z.string().regex(/^#[0-9A-Fa-f]{6}$/, { error: "Color inválido" });

/** Convierte errores de Zod en { campo: mensaje }. */
export function fieldErrors(error: z.ZodError): Record<string, string> {
  const out: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = issue.path.join(".") || "_";
    if (!out[key]) out[key] = issue.message;
  }
  return out;
}

/** Evita redirecciones abiertas: sólo rutas internas. */
export function safeNext(next: string | null | undefined, fallback = "/") {
  if (!next || !next.startsWith("/") || next.startsWith("//") || next.startsWith("/\\")) return fallback;
  return next;
}
