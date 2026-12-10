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

async function groupLabels(groupIds: string[]) {
  const map = new Map<string, string>();
  const ids = [...new Set(groupIds.filter(Boolean))];
  if (!ids.length) return map;
  const supabase = await createClient();
  const { data } = await supabase
    .from("groups")
    .select("id, name, semester:semesters(number, campus:campuses(name))")
    .in("id", ids);
  for (const g of (data ?? []) as unknown as { id: string; name: string; semester: { number: number; campus: { name: string } | null } | null }[]) {
    map.set(g.id, [g.semester?.campus?.name, g.semester ? `${g.semester.number}°` : null, `Grupo ${g.name}`].filter(Boolean).join(" · "));
  }
  return map;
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

function relationFor(userId: string, otherId: string, friendships: Friendship[]): { relation: Relation; friendshipId: string | null } {
  if (otherId === userId) return { relation: "self", friendshipId: null };
  const f = friendships.find((x) => x.requester_id === otherId || x.addressee_id === otherId);
  if (!f) return { relation: "none", friendshipId: null };
  if (f.status === "accepted") return { relation: "friends", friendshipId: f.id };
  return { relation: f.requester_id === userId ? "outgoing" : "incoming", friendshipId: f.id };
}

async function toPeople(userId: string, profiles: PublicProfile[], friendships: Friendship[]): Promise<Person[]> {
  const labels = await groupLabels(profiles.map((p) => p.group_id ?? ""));
  return profiles.map((p) => ({
    ...p,
    groupLabel: p.group_id ? (labels.get(p.group_id) ?? null) : null,
    ...relationFor(userId, p.id, friendships),
  }));
}

/** Busca estudiantes por nombre (sólo perfiles que aceptan aparecer en búsquedas). */
export async function searchStudents(userId: string, query: string, friendships: Friendship[]): Promise<Person[]> {
  const q = query.trim().replace(/[%_,()\\]/g, " ").replace(/\s+/g, " ");
  if (q.length < 2) return [];
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("public_profiles")
    .select(PUBLIC_COLUMNS)
    .ilike("full_name", `%${q}%`)
    .neq("id", userId)
    .order("full_name")
    .limit(25);
  if (error) throw new Error(`No se pudo buscar: ${error.message}`);
  return toPeople(userId, (data ?? []) as PublicProfile[], friendships);
}

/** Personas relacionadas conmigo (amigos y solicitudes). */
export async function getConnections(userId: string, friendships: Friendship[]) {
  const ids = friendships.map((f) => (f.requester_id === userId ? f.addressee_id : f.requester_id));
  if (!ids.length) return { friends: [], incoming: [], outgoing: [] };
  const supabase = await createClient();
  const { data, error } = await supabase.from("public_profiles").select(PUBLIC_COLUMNS).in("id", ids);
  if (error) throw new Error(`No se pudieron cargar tus amigos: ${error.message}`);
  const people = await toPeople(userId, (data ?? []) as PublicProfile[], friendships);
  const byName = (a: Person, b: Person) => a.full_name.localeCompare(b.full_name, "es");
  return {
    friends: people.filter((p) => p.relation === "friends").sort(byName),
    incoming: people.filter((p) => p.relation === "incoming"),
    outgoing: people.filter((p) => p.relation === "outgoing"),
  };
}

export async function getPerson(userId: string, personId: string): Promise<Person | null> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("public_profiles").select(PUBLIC_COLUMNS).eq("id", personId).maybeSingle();
  if (error) throw new Error(`No se pudo cargar el perfil: ${error.message}`);
  if (!data) return null;
  const friendships = await getMyFriendships(userId);
  return (await toPeople(userId, [data as PublicProfile], friendships))[0] ?? null;
}

export async function countIncomingRequests(userId: string) {
  const supabase = await createClient();
  const { count } = await supabase
    .from("friendships")
    .select("id", { count: "exact", head: true })
    .eq("addressee_id", userId)
    .eq("status", "pending");
  return count ?? 0;
}
