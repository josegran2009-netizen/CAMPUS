import "server-only";
import { createClient } from "@/lib/supabase/server";

export interface PublicProfile {
  id: string;
  full_name: string;
  avatar_url: string | null;
  campus_id: string | null;
  semester_id: string | null;
  group_id: string | null;
  birthday_md: string | null;
  schedule_shared: boolean;
}

export interface Friendship {
  id: string;
  requester_id: string;
  addressee_id: string;
  status: "pending" | "accepted";
  created_at: string;
}

export type Relation = "none" | "friends" | "incoming" | "outgoing" | "self";

export interface Person extends PublicProfile {
  groupLabel: string | null;
  relation: Relation;
  friendshipId: string | null;
}

const PUBLIC_COLUMNS = "id, full_name, avatar_url, campus_id, semester_id, group_id, birthday_md, schedule_shared";

interface PeopleRow extends PublicProfile {
  group_label: string | null;
  relation: Exclude<Relation, "self">;
  friendship_id: string | null;
}

/** Una sola consulta: perfiles + grupo + relación conmigo (función list_people). */
async function listPeople(args: { p_query?: string; p_ids?: string[] }): Promise<Person[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("list_people", args);
  if (error) throw new Error(`No se pudieron cargar los estudiantes: ${error.message}`);
  return ((data ?? []) as PeopleRow[]).map(({ group_label, friendship_id, ...p }) => ({ ...p, groupLabel: group_label, friendshipId: friendship_id }));
}

export async function getMyFriendships(userId: string): Promise<Friendship[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("friendships")
    .select("id, requester_id, addressee_id, status, created_at")
    .or(`requester_id.eq.${userId},addressee_id.eq.${userId}`)
    .order("created_at", { ascending: false });
  if (error) throw new Error(`No se pudieron cargar tus amistades: ${error.message}`);
  return (data ?? []) as Friendship[];
}

/** Busca estudiantes por nombre (sólo perfiles que aceptan aparecer en búsquedas). */
export async function searchStudents(query: string): Promise<Person[]> {
  const q = query.trim().replace(/[%_,()\\]/g, " ").replace(/\s+/g, " ");
  if (q.length < 2) return [];
  return (await listPeople({ p_query: q })).slice(0, 25);
}

/** Personas relacionadas conmigo (amigos y solicitudes). */
export async function getConnections() {
  const people = await listPeople({});
  const byName = (a: Person, b: Person) => a.full_name.localeCompare(b.full_name, "es");
  return {
    friends: people.filter((p) => p.relation === "friends").sort(byName),
    incoming: people.filter((p) => p.relation === "incoming"),
    outgoing: people.filter((p) => p.relation === "outgoing"),
  };
}

export async function getPerson(userId: string, personId: string): Promise<Person | null> {
  if (personId === userId) {
    const supabase = await createClient();
    const { data } = await supabase.from("public_profiles").select(PUBLIC_COLUMNS).eq("id", personId).maybeSingle();
    return data ? { ...(data as PublicProfile), groupLabel: null, relation: "self", friendshipId: null } : null;
  }
  return (await listPeople({ p_ids: [personId] }))[0] ?? null;
}

/** Contadores y grupo para la navegación, en una sola consulta. */
export async function getNavInfo() {
  const supabase = await createClient();
  const { data } = await supabase.rpc("my_nav_info");
  const row = (Array.isArray(data) ? data[0] : data) as { group_label: string | null; pending_requests: number; unread_messages: number } | undefined;
  return { groupLabel: row?.group_label ?? null, pendingRequests: Number(row?.pending_requests ?? 0), unreadMessages: Number(row?.unread_messages ?? 0) };
}
