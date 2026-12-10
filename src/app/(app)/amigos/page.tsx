import type { Metadata } from "next";
import { Search } from "lucide-react";
import { requireOnboardedProfile } from "@/lib/auth";
import { getConnections, getMyFriendships, searchStudents } from "@/lib/data/social";
import { PageHeader } from "@/components/ui/page-header";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/field";
import { PersonRow } from "@/components/social/person-row";
import { FriendsList } from "@/components/social/friends-list";
import { FriendshipsRefresh } from "@/components/realtime/friendships-refresh";

export const metadata: Metadata = { title: "Amigos" };

export default async function Page({ searchParams }: PageProps<"/amigos">) {
  const { user } = await requireOnboardedProfile();
  const sp = await searchParams;
  const q = typeof sp.q === "string" ? sp.q.slice(0, 60) : "";

  const friendships = await getMyFriendships(user.id);
  const [connections, results] = await Promise.all([getConnections(user.id, friendships), q ? searchStudents(user.id, q, friendships) : Promise.resolve([])]);

  return (
    <>
      <FriendshipsRefresh userId={user.id} />
      <PageHeader eyebrow="Tu comunidad" title="Amigos" />

      <form action="/amigos" method="get" role="search" className="relative mb-6 animate-fade-up">
        <Search className="pointer-events-none absolute left-4 top-1/2 size-4 -translate-y-1/2 text-subtle" aria-hidden />
        <Input name="q" type="search" defaultValue={q} placeholder="Buscar estudiantes por nombre" aria-label="Buscar estudiantes" minLength={2} maxLength={60} className="pl-11" enterKeyHint="search" />
      </form>

      <div className="flex flex-col gap-6">
        {q && (
          <section aria-labelledby="resultados">
            <h2 id="resultados" className="mb-3 px-1 text-[15px] font-semibold">Resultados para “{q}”</h2>
            {q.trim().length < 2 ? (
              <Card className="p-6 text-center text-sm text-muted">Escribe al menos 2 letras.</Card>
            ) : results.length === 0 ? (
              <Card className="p-6 text-center text-sm text-muted">No encontramos estudiantes con ese nombre. Puede que hayan ocultado su perfil de las búsquedas.</Card>
            ) : (
              <Card>
                <ul className="divide-y divide-line">
                  {results.map((p) => <PersonRow key={p.id} person={p} />)}
                </ul>
              </Card>
            )}
          </section>
        )}

        {connections.incoming.length > 0 && (
          <section aria-labelledby="recibidas">
            <h2 id="recibidas" className="mb-3 px-1 text-[15px] font-semibold">
              Solicitudes recibidas <span className="ml-1 rounded-full bg-brand-500 px-2 py-0.5 text-[11px] text-white">{connections.incoming.length}</span>
            </h2>
            <Card>
              <ul className="divide-y divide-line">
                {connections.incoming.map((p) => <PersonRow key={p.id} person={p} />)}
              </ul>
            </Card>
          </section>
        )}

        <FriendsList friends={connections.friends} />

        {connections.outgoing.length > 0 && (
          <section aria-labelledby="enviadas">
            <h2 id="enviadas" className="mb-3 px-1 text-[15px] font-semibold text-muted">Solicitudes enviadas</h2>
            <Card>
              <ul className="divide-y divide-line">
                {connections.outgoing.map((p) => <PersonRow key={p.id} person={p} />)}
              </ul>
            </Card>
          </section>
        )}
      </div>
    </>
  );
}
