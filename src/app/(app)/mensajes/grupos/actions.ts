"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { getSessionUser } from "@/lib/auth";
import { friendlyError } from "@/lib/errors";
import { uuidSchema } from "@/lib/validation";
import { GROUP_MESSAGE_COLUMNS, type GroupMessage } from "@/lib/data/group-chats";
import type { ActionState } from "@/lib/types";

const nameSchema = z.string().trim().min(1, { error: "Escribe un nombre para el grupo" }).max(60, { error: "Máximo 60 caracteres" });
const bodySchema = z.string().trim().min(1, { error: "Escribe un mensaje" }).max(2000, { error: "Máximo 2000 caracteres" });
const membersSchema = z.array(uuidSchema).min(1, { error: "Elige al menos a un amigo" }).max(60, { error: "Máximo 60 integrantes" });

function sqlError(error: { code?: string; message?: string }, fallback: string) {
  if (error.code === "42883" || error.code === "42P01") return "Falta correr el SQL de esta etapa en Supabase.";
  if (error.code === "42501" || error.code === "23514") return error.message || fallback;
  return friendlyError(error, fallback);
}

/** Crea un grupo con amigos y abre el chat. */
export async function createChatGroup(_: ActionState, formData: FormData): Promise<ActionState> {
  const user = await getSessionUser();
  if (!user) return { error: "Tu sesión expiró." };
  const name = nameSchema.safeParse(formData.get("name"));
  const members = membersSchema.safeParse(formData.getAll("members"));
  if (!name.success) return { fieldErrors: { name: name.error.issues[0]?.message ?? "" }, error: "Revisa el nombre." };
  if (!members.success) return { error: members.error.issues[0]?.message };

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("create_chat_group", { p_name: name.data, p_members: members.data });
  if (error || !data) return { error: sqlError(error ?? {}, "No se pudo crear el grupo.") };
  revalidatePath("/mensajes");
  redirect(`/mensajes/grupos/${data as string}`);
}

export async function sendGroupMessage(groupId: string, body: string): Promise<{ error?: string; message?: GroupMessage }> {
  const user = await getSessionUser();
  if (!user) return { error: "Tu sesión expiró." };
  const g = uuidSchema.safeParse(groupId);
  const text = bodySchema.safeParse(body);
  if (!g.success) return { error: "Grupo inválido." };
  if (!text.success) return { error: text.error.issues[0]?.message };
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("group_messages")
    .insert({ group_id: g.data, sender_id: user.id, body: text.data })
    .select(GROUP_MESSAGE_COLUMNS)
    .single();
  if (error) {
    if (error.code === "42501" || /row-level/i.test(error.message)) return { error: "Ya no perteneces a este grupo." };
    return { error: friendlyError(error, "No se pudo enviar el mensaje.") };
  }
  return { message: data as GroupMessage };
}

export async function markGroupRead(groupId: string): Promise<void> {
  const user = await getSessionUser();
  const g = uuidSchema.safeParse(groupId);
  if (!user || !g.success) return;
  const supabase = await createClient();
  await supabase.rpc("mark_chat_group_read", { p_group: g.data });
  revalidatePath("/", "layout");
}

export async function addGroupMembers(groupId: string, memberIds: string[]): Promise<{ error?: string }> {
  const user = await getSessionUser();
  if (!user) return { error: "Tu sesión expiró." };
  const g = uuidSchema.safeParse(groupId);
  const members = membersSchema.safeParse(memberIds);
  if (!g.success) return { error: "Grupo inválido." };
  if (!members.success) return { error: members.error.issues[0]?.message };
  const supabase = await createClient();
  const { error } = await supabase.rpc("add_chat_group_members", { p_group: g.data, p_members: members.data });
  if (error) return { error: sqlError(error, "No se pudieron agregar.") };
  revalidatePath(`/mensajes/grupos/${g.data}`);
  return {};
}

/** El dueño quita a alguien del grupo. */
export async function removeGroupMember(groupId: string, memberId: string): Promise<{ error?: string }> {
  const user = await getSessionUser();
  if (!user) return { error: "Tu sesión expiró." };
  const g = uuidSchema.safeParse(groupId);
  const m = uuidSchema.safeParse(memberId);
  if (!g.success || !m.success) return { error: "Datos inválidos." };
  const supabase = await createClient();
  const { data, error } = await supabase.from("chat_group_members").delete().eq("group_id", g.data).eq("user_id", m.data).select("user_id");
  if (error) return { error: friendlyError(error, "No se pudo quitar.") };
  if (!data?.length) return { error: "Sólo quien creó el grupo puede quitar integrantes." };
  revalidatePath(`/mensajes/grupos/${g.data}`);
  return {};
}

/** Salir del grupo (si eras el último, el grupo se borra). */
export async function leaveGroup(groupId: string): Promise<{ error?: string }> {
  const user = await getSessionUser();
  if (!user) return { error: "Tu sesión expiró." };
  const g = uuidSchema.safeParse(groupId);
  if (!g.success) return { error: "Grupo inválido." };
  const supabase = await createClient();
  const { error } = await supabase.from("chat_group_members").delete().eq("group_id", g.data).eq("user_id", user.id);
  if (error) return { error: friendlyError(error, "No se pudo salir del grupo.") };
  revalidatePath("/mensajes");
  redirect("/mensajes");
}
