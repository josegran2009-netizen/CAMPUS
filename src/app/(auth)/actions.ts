"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { emailSchema, fieldErrors, fullNameSchema, passwordSchema, safeNext } from "@/lib/validation";
import { friendlyError } from "@/lib/errors";
import type { ActionState } from "@/lib/types";

async function siteUrl() {
  if (process.env.NEXT_PUBLIC_SITE_URL) return process.env.NEXT_PUBLIC_SITE_URL.replace(/\/$/, "");
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host");
  const proto = h.get("x-forwarded-proto") ?? "http";
  return `${proto}://${host}`;
}

export async function signIn(_: ActionState, formData: FormData): Promise<ActionState> {
  const parsed = z
    .object({ email: emailSchema, password: z.string().min(1, { error: "Escribe tu contraseña" }) })
    .safeParse({ email: formData.get("email"), password: formData.get("password") });
  if (!parsed.success) return { fieldErrors: fieldErrors(parsed.error) };

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword(parsed.data);
  if (error) return { error: friendlyError(error) };
  redirect(safeNext(formData.get("next") as string | null, "/"));
}

export async function signUp(_: ActionState, formData: FormData): Promise<ActionState> {
  const parsed = z
    .object({
      full_name: fullNameSchema,
      email: emailSchema,
      password: passwordSchema,
      confirm: z.string(),
    })
    .refine((d) => d.password === d.confirm, { path: ["confirm"], error: "Las contraseñas no coinciden" })
    .safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { fieldErrors: fieldErrors(parsed.error) };

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp({
    email: parsed.data.email,
    password: parsed.data.password,
    options: {
      data: { full_name: parsed.data.full_name },
      emailRedirectTo: `${await siteUrl()}/auth/confirm?next=/bienvenida`,
    },
  });
  if (error) return { error: friendlyError(error, "No se pudo crear la cuenta. Intenta de nuevo.") };
  // Con confirmación por correo activa, Supabase responde sin error si el correo ya existe,
  // pero el usuario regresa sin identidades.
  if (data.user && data.user.identities?.length === 0) return { error: "Ya existe una cuenta con ese correo. Inicia sesión o recupera tu contraseña." };
  // Si la confirmación por correo está desactivada, ya hay sesión.
  if (data.session) redirect("/bienvenida");
  return {
    ok: true,
    message: `Te enviamos un correo a ${parsed.data.email}. Abre el enlace para confirmar tu cuenta.`,
  };
}

export async function requestPasswordReset(_: ActionState, formData: FormData): Promise<ActionState> {
  const parsed = z.object({ email: emailSchema }).safeParse({ email: formData.get("email") });
  if (!parsed.success) return { fieldErrors: fieldErrors(parsed.error) };

  const supabase = await createClient();
  const { error } = await supabase.auth.resetPasswordForEmail(parsed.data.email, {
    redirectTo: `${await siteUrl()}/auth/confirm?next=/restablecer`,
  });
  if (error && /rate limit|too many/i.test(error.message)) return { error: friendlyError(error) };
  // Mismo mensaje exista o no la cuenta, para no revelar qué correos están registrados.
  return { ok: true, message: "Si existe una cuenta con ese correo, recibirás un enlace para restablecer tu contraseña." };
}

export async function updatePassword(_: ActionState, formData: FormData): Promise<ActionState> {
  const parsed = z
    .object({ password: passwordSchema, confirm: z.string() })
    .refine((d) => d.password === d.confirm, { path: ["confirm"], error: "Las contraseñas no coinciden" })
    .safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { fieldErrors: fieldErrors(parsed.error) };

  const supabase = await createClient();
  const { error } = await supabase.auth.updateUser({ password: parsed.data.password });
  if (error) return { error: friendlyError(error) };
  redirect("/inicio?contrasena=actualizada");
}
