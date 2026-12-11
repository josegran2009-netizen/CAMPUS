import "server-only";
import { createClient } from "@/lib/supabase/server";

export interface GroupMessage {
  id: string;
  group_id: string;
  sender_id: string | null;
  body: string;
  created_at: string;
}

export interface ChatGroupSummary {
  id: string;
  name: string;
  members: number;
  lastBody: string | null;
  lastAt: string;
  lastSender: string | null;
  lastFromMe: boolean;
  unread: number;
}

export interface ChatGroupPerson {
  id: string;
  full_name: string;
  avatar_url: string | null;
  is_owner: boolean;
}

export const GROUP_MESSAGE_COLUMNS = "id, group_id, sender_id, body, created_at";

/** Mis chats de grupo con su último mensaje y no leídos. */
export async function getMyChatGroups(): Promise<ChatGroupSummary[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("my_chat_groups");
  // Si aún no se corre el SQL de esta etapa, simplemente no hay grupos.
  if (error) return [];
  return ((data ?? []) as {
    id: string; name: string; members: number; last_body: string | null; last_at: string; last_sender: string | null; last_from_me: boolean | null; unread: number;
  }[]).map((r) => ({
    id: r.id,
    name: r.name,
    members: Number(r.members),
    lastBody: r.last_body,
    lastAt: r.last_at,
    lastSender: r.last_sender,
    lastFromMe: Boolean(r.last_from_me),
    unread: Number(r.unread),
  }));
}

/** Grupo, integrantes y últimos mensajes (null si no existe o no eres integrante). */
export async function getChatGroup(groupId: string, limit = 100) {
  const supabase = await createClient();
  const [group, people, messages] = await Promise.all([
    supabase.from("chat_groups").select("id, name").eq("id", groupId).maybeSingle(),
    supabase.rpc("chat_group_people", { p_group: groupId }),
    supabase.from("group_messages").select(GROUP_MESSAGE_COLUMNS).eq("group_id", groupId).order("created_at", { ascending: false }).limit(limit),
  ]);
  if (group.error || !group.data) return null;
  return {
    id: group.data.id as string,
    name: group.data.name as string,
    people: (people.data ?? []) as ChatGroupPerson[],
    messages: ((messages.data ?? []) as GroupMessage[]).reverse(),
  };
}
