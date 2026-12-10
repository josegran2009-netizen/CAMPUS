"use client";

import { useOnlineSet } from "@/components/realtime/presence";
import { Card } from "@/components/ui/card";
import { PersonRow } from "./person-row";
import type { Person } from "@/lib/data/social";

/** Lista de amigos con los conectados primero. */
export function FriendsList({ friends }: { friends: Person[] }) {
  const online = useOnlineSet();
  const sorted = [...friends].sort((a, b) => Number(online.has(b.id)) - Number(online.has(a.id)));
  const onlineCount = friends.filter((f) => online.has(f.id)).length;
  return (
    <section aria-labelledby="mis-amigos">
      <div className="mb-3 flex items-baseline justify-between px-1">
        <h2 id="mis-amigos" className="text-[15px] font-semibold">Mis amigos</h2>
        <span className="text-[13px] text-muted">
          {friends.length} {friends.length === 1 ? "amigo" : "amigos"}
          {onlineCount > 0 && <span className="text-success"> · {onlineCount} en línea</span>}
        </span>
      </div>
      {friends.length === 0 ? (
        <Card className="p-6 text-center text-sm text-muted">Aún no tienes amigos en CAMPUS. Busca a tus compañeros por su nombre.</Card>
      ) : (
        <Card>
          <ul className="divide-y divide-line">
            {sorted.map((p) => (
              <PersonRow key={p.id} person={p} />
            ))}
          </ul>
        </Card>
      )}
    </section>
  );
}
