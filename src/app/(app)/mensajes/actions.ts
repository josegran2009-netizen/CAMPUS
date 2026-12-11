"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { getSessionUser } from "@/lib/auth";
import { friendlyError } from "@/lib/errors";
import { uuidSchema } from "@/lib/validation";
import { MESSAGE_COLUMNS, type Message } from "@/lib/data/messages";

const bodySchema = z.string().trim().min(1, { error: "Escribe un mensaje" }).max(2000, { error: "Máximo 2000 caracteres" });

export async function sendMessage(partnerId: string, body: string): Promise<{ error?: string; message?: Message }> {
  const user = await getSessionUser();
  if (!user) return { error: "Tu sesión expiró." };
  const to = uuidSchema.safeParse(partnerId);
  const text = bodySchema.safeParse(body);
  if (!to.success) return { error: "Destinatario inválido." };
  if (!text.success) return { error: text.error.issues[0]?.message };
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("messages")
    .insert({ sender_id: user.id, recipient_id: to.data, body: text.data })
    .select(MESSAGE_COLUMNS)
    .single();
  if (error) {
    if (error.code === "42501" || /row-level/i.test(error.message)) return { error: "Sólo puedes escribir a tus amigos." };
    return { error: friendlyError(error, "No se pudo enviar el mensaje.") };
  }
  revalidatePath("/mensajes");
  return { message: data as Message };
}

/** Marca como leídos los mensajes recibidos de un compañero. */
export async function markConversationRead(partnerId: string): Promise<void> {
  const user = await getSessionUser();
  const to = uuidSchema.safeParse(partnerId);
  if (!user || !to.success) return;
  const supabase = await createClient();
  await supabase
    .from("messages")
    .update({ read_at: new Date().toISOString() })
    .eq("recipient_id", user.id)
    .eq("sender_id", to.data)
    .is("read_at", null);
  revalidatePath("/", "layout");
}
