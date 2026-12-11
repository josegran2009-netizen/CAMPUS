import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronLeft } from "lucide-react";
import { requireOnboardedProfile } from "@/lib/auth";
import { getPerson } from "@/lib/data/social";
import { getThread } from "@/lib/data/messages";
import { uuidSchema } from "@/lib/validation";
import { Avatar } from "@/components/ui/avatar";
import { ChatThread } from "@/components/messages/chat-thread";
import { OnlineBadge } from "@/components/social/online-badge";

export const metadata: Metadata = { title: "Conversación" };

export default async function Page({ params }: PageProps<"/mensajes/[id]">) {
  const { user } = await requireOnboardedProfile();
  const { id } = await params;
  if (!uuidSchema.safeParse(id).success || id === user.id) notFound();
  const [person, messages] = await Promise.all([getPerson(user.id, id), getThread(user.id, id)]);
  if (!person) notFound();
  const isFriend = person.relation === "friends";

  return (
    <>
      <header className="sticky top-0 z-20 -mx-4 mb-4 flex items-center gap-3 border-b border-line bg-ink-900/85 px-4 py-3 backdrop-blur-xl sm:-mx-6 sm:px-6">
        <Link href="/mensajes" className="-ml-1 rounded-full p-1 text-muted hover:text-fg" aria-label="Volver a mensajes">
          <ChevronLeft className="size-5" />
        </Link>
        <Link href={`/amigos/${person.id}`} className="flex min-w-0 items-center gap-3">
          <Avatar name={person.full_name} src={person.avatar_url} size={36} />
          <span className="min-w-0">
            <span className="block truncate font-medium">{person.full_name || "Estudiante"}</span>
            {isFriend && <span className="block text-[12px] text-muted"><OnlineBadge id={person.id} /></span>}
          </span>
        </Link>
      </header>
      <ChatThread userId={user.id} partnerId={person.id} partnerName={person.full_name.split(" ")[0] || "tu amigo"} initial={messages} canSend={isFriend} />
    </>
  );
}
