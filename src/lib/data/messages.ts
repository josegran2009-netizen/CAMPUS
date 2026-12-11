import "server-only";
import { createClient } from "@/lib/supabase/server";
import type { PublicProfile } from "@/lib/data/social";

export interface Message {
  id: string;
  sender_id: string;
  recipient_id: string;
  body: string;
  created_at: string;
  read_at: string | null;
}

export interface Conversation {
  partner: Pick<PublicProfile, "id" | "full_name" | "avatar_url">;
  lastBody: string;
  lastAt: string;
  lastFromMe: boolean;
  unread: number;
}

export const MESSAGE_COLUMNS = "id, sender_id, recipient_id, body, created_at, read_at";

export async function getConversations(): Promise<Conversation[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("my_conversations");
  if (error) throw new Error(`No se pudieron cargar tus mensajes: ${error.message}`);
  const rows = (data ?? []) as { partner_id: string; last_body: string; last_at: string; last_from_me: boolean; unread: number }[];
  if (!rows.length) return [];
  const { data: people } = await supabase.from("public_profiles").select("id, full_name, avatar_url").in("id", rows.map((r) => r.partner_id));
  const byId = new Map((people ?? []).map((p) => [p.id as string, p as Conversation["partner"]]));
  return rows.map((r) => ({
    partner: byId.get(r.partner_id) ?? { id: r.partner_id, full_name: "Estudiante", avatar_url: null },
    lastBody: r.last_body,
    lastAt: r.last_at,
    lastFromMe: r.last_from_me,
    unread: Number(r.unread),
  }));
}

/** Últimos mensajes con un compañero, del más antiguo al más reciente. */
export async function getThread(userId: string, partnerId: string, limit = 100): Promise<Message[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("messages")
    .select(MESSAGE_COLUMNS)
    .or(`and(sender_id.eq.${userId},recipient_id.eq.${partnerId}),and(sender_id.eq.${partnerId},recipient_id.eq.${userId})`)
    .order("created_at", { ascending: false })
    .limit(limit);
  if (error) throw new Error(`No se pudo cargar la conversación: ${error.message}`);
  return ((data ?? []) as Message[]).reverse();
}

export async function countUnreadMessages(userId: string) {
  const supabase = await createClient();
  const { count } = await supabase
    .from("messages")
    .select("id", { count: "exact", head: true })
    .eq("recipient_id", userId)
    .is("read_at", null);
  return count ?? 0;
}
