import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronLeft, Users } from "lucide-react";
import { requireOnboardedProfile } from "@/lib/auth";
import { getChatGroup } from "@/lib/data/group-chats";
import { getConnections } from "@/lib/data/social";
import { uuidSchema } from "@/lib/validation";
import { GroupChatThread } from "@/components/messages/group-chat-thread";
import { GroupMembers } from "@/components/messages/group-members";

export const metadata: Metadata = { title: "Grupo" };

export default async function Page({ params }: PageProps<"/mensajes/grupos/[id]">) {
  const { user } = await requireOnboardedProfile();
  const { id } = await params;
  if (!uuidSchema.safeParse(id).success) notFound();
  const [group, { friends }] = await Promise.all([getChatGroup(id), getConnections()]);
  if (!group) notFound();
  const inGroup = new Set(group.people.map((p) => p.id));
  const names = group.people.filter((p) => p.id !== user.id).map((p) => p.full_name.split(" ")[0]).filter(Boolean);

  return (
    <>
      <header className="sticky top-0 z-20 -mx-4 mb-4 flex items-center gap-3 border-b border-line bg-ink-900/85 px-4 py-3 backdrop-blur-xl sm:-mx-6 sm:px-6">
        <Link href="/mensajes" className="-ml-1 rounded-full p-1 text-muted hover:text-fg" aria-label="Volver a mensajes">
          <ChevronLeft className="size-5" />
        </Link>
        <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-brand-500 to-cyan-600 text-white">
          <Users className="size-4" aria-hidden />
        </span>
        <span className="min-w-0">
          <span className="block truncate font-medium">{group.name}</span>
          <span className="block truncate text-[12px] text-muted">Tú{names.length ? `, ${names.join(", ")}` : ""}</span>
        </span>
      </header>
      <GroupMembers
        userId={user.id}
        groupId={group.id}
        people={group.people}
        friendsNotInGroup={friends.filter((f) => !inGroup.has(f.id)).map((f) => ({ id: f.id, full_name: f.full_name, avatar_url: f.avatar_url }))}
      />
      <GroupChatThread userId={user.id} groupId={group.id} groupName={group.name} people={group.people} initial={group.messages} />
    </>
  );
}
