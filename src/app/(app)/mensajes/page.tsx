import type { Metadata } from "next";
import Link from "next/link";
import { MessageCircle, Plus, Users } from "lucide-react";
import { requireOnboardedProfile } from "@/lib/auth";
import { getConversations } from "@/lib/data/messages";
import { getMyChatGroups } from "@/lib/data/group-chats";
import { getConnections } from "@/lib/data/social";
import { PageHeader } from "@/components/ui/page-header";
import { Card } from "@/components/ui/card";
import { Avatar } from "@/components/ui/avatar";
import { MessagesRefresh } from "@/components/messages/conversations-refresh";
import { buttonClasses } from "@/components/ui/button";
import { cn } from "@/lib/cn";

export const metadata: Metadata = { title: "Mensajes" };

const fmt = new Intl.DateTimeFormat("es-MX", { day: "numeric", month: "short", timeZone: "America/Mexico_City" });

export default async function Page() {
  const { user } = await requireOnboardedProfile();
  const [conversations, { friends }, groups] = await Promise.all([getConversations(), getConnections(), getMyChatGroups()]);
  const withChat = new Set(conversations.map((c) => c.partner.id));
  const others = friends.filter((f) => !withChat.has(f.id));

  return (
    <>
      <MessagesRefresh userId={user.id} />
      <PageHeader
        eyebrow="Con tus amigos"
        title="Mensajes"
        action={
          friends.length > 0 ? (
            <Link href="/mensajes/grupos/nuevo" className={buttonClasses("secondary", "sm")}>
              <Plus className="size-4" /> Nuevo grupo
            </Link>
          ) : null
        }
      />
      <div className="flex flex-col gap-6">
        {groups.length > 0 && (
          <section aria-labelledby="grupos">
            <h2 id="grupos" className="mb-3 px-1 text-[15px] font-semibold">Grupos</h2>
            <Card>
              <ul className="divide-y divide-line">
                {groups.map((g) => (
                  <li key={g.id}>
                    <Link href={`/mensajes/grupos/${g.id}`} className="flex items-center gap-3 p-3.5 hover:bg-hover">
                      <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-brand-500 to-cyan-600 text-white">
                        <Users className="size-5" aria-hidden />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="flex items-baseline justify-between gap-2">
                          <span className={cn("truncate", g.unread ? "font-semibold" : "font-medium")}>{g.name}</span>
                          <span className="shrink-0 text-[12px] text-subtle">{fmt.format(new Date(g.lastAt))}</span>
                        </span>
                        <span className="flex items-center justify-between gap-2">
                          <span className={cn("truncate text-[13px]", g.unread ? "text-fg" : "text-muted")}>
                            {g.lastBody ? `${g.lastFromMe ? "Tú" : (g.lastSender ?? "Alguien")}: ${g.lastBody}` : `${g.members} integrantes`}
                          </span>
                          {g.unread > 0 && <span className="shrink-0 rounded-full bg-brand-500 px-1.5 text-[11px] font-semibold leading-[18px] text-white">{g.unread}</span>}
                        </span>
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </Card>
          </section>
        )}

        {conversations.length > 0 ? (
          <Card>
            <ul className="divide-y divide-line">
              {conversations.map((c) => (
                <li key={c.partner.id}>
                  <Link href={`/mensajes/${c.partner.id}`} className="flex items-center gap-3 p-3.5 hover:bg-hover">
                    <Avatar name={c.partner.full_name} src={c.partner.avatar_url} size={44} />
                    <span className="min-w-0 flex-1">
                      <span className="flex items-baseline justify-between gap-2">
                        <span className={cn("truncate", c.unread ? "font-semibold" : "font-medium")}>{c.partner.full_name || "Estudiante"}</span>
                        <span className="shrink-0 text-[12px] text-subtle">{fmt.format(new Date(c.lastAt))}</span>
                      </span>
                      <span className="flex items-center justify-between gap-2">
                        <span className={cn("truncate text-[13px]", c.unread ? "text-fg" : "text-muted")}>
                          {c.lastFromMe ? "Tú: " : ""}
                          {c.lastBody}
                        </span>
                        {c.unread > 0 && <span className="shrink-0 rounded-full bg-brand-500 px-1.5 text-[11px] font-semibold leading-[18px] text-white">{c.unread}</span>}
                      </span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </Card>
        ) : (
          <Card className="flex flex-col items-center gap-2 p-8 text-center text-sm text-muted">
            <MessageCircle className="size-7" aria-hidden />
            {friends.length ? "Aún no tienes conversaciones. Escríbele a un amigo." : "Agrega amigos para poder enviarles mensajes."}
            {!friends.length && <Link href="/amigos" className="mt-1 font-medium text-brand-300">Buscar amigos</Link>}
          </Card>
        )}

        {others.length > 0 && (
          <section aria-labelledby="escribir">
            <h2 id="escribir" className="mb-3 px-1 text-[15px] font-semibold">Escribir a un amigo</h2>
            <div className="flex gap-3 overflow-x-auto pb-1">
              {others.map((f) => (
                <Link key={f.id} href={`/mensajes/${f.id}`} className="flex w-20 shrink-0 flex-col items-center gap-1.5 text-center">
                  <Avatar name={f.full_name} src={f.avatar_url} size={52} />
                  <span className="w-full truncate text-[12px] text-muted">{f.full_name.split(" ")[0]}</span>
                </Link>
              ))}
            </div>
          </section>
        )}
      </div>
    </>
  );
}
