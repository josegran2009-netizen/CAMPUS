"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getSessionUser } from "@/lib/auth";
import { friendlyError } from "@/lib/errors";
import { uuidSchema } from "@/lib/validation";
import type { ActionState } from "@/lib/types";

function done(): ActionState {
  revalidatePath("/amigos", "layout");
  revalidatePath("/", "layout");
  return { ok: true };
}

export async function sendFriendRequest(addresseeId: string): Promise<ActionState> {
  const user = await getSessionUser();
  if (!user) return { error: "Tu sesión expiró." };
  const id = uuidSchema.safeParse(addresseeId);
  if (!id.success || id.data === user.id) return { error: "Usuario inválido." };
  const supabase = await createClient();
  const { error } = await supabase.from("friendships").insert({ requester_id: user.id, addressee_id: id.data });
  if (error) {
    if (error.code === "23505") return { error: "Ya existe una solicitud entre ustedes. Revisa tus solicitudes." };
    return { error: friendlyError(error, "No se pudo enviar la solicitud.") };
  }
  return done();
}

export async function respondFriendRequest(friendshipId: string, accept: boolean): Promise<ActionState> {
  const user = await getSessionUser();
  if (!user) return { error: "Tu sesión expiró." };
  const id = uuidSchema.safeParse(friendshipId);
  if (!id.success) return { error: "Solicitud inválida." };
  const supabase = await createClient();
  const q = accept
    ? supabase.from("friendships").update({ status: "accepted" }).eq("id", id.data).eq("addressee_id", user.id).eq("status", "pending").select("id")
    : supabase.from("friendships").delete().eq("id", id.data).eq("addressee_id", user.id).eq("status", "pending").select("id");
  const { data, error } = await q;
  if (error) return { error: friendlyError(error) };
  if (!data?.length) return { error: "La solicitud ya no está disponible." };
  return done();
}

/** Cancela una solicitud enviada o elimina una amistad. */
export async function removeFriendship(friendshipId: string): Promise<ActionState> {
  const id = uuidSchema.safeParse(friendshipId);
  if (!id.success) return { error: "Registro inválido." };
  const supabase = await createClient();
  const { data, error } = await supabase.from("friendships").delete().eq("id", id.data).select("id");
  if (error) return { error: friendlyError(error) };
  if (!data?.length) return { error: "No se encontró la amistad." };
  return done();
}
