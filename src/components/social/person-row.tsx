"use client";

import Link from "next/link";
import { Cake } from "lucide-react";
import { Avatar } from "@/components/ui/avatar";
import { FriendButton } from "./friend-button";
import { useOnline } from "@/components/realtime/presence";
import { useNow } from "@/hooks/use-now";
import { daysUntilBirthday } from "@/lib/birthday";
import type { Person } from "@/lib/data/social";

export function PersonRow({ person, showButton = true }: { person: Person; showButton?: boolean }) {
  const online = useOnline(person.id) && person.relation === "friends";
  const now = useNow(60_000);
  const bdayDays = person.birthday_md && now ? daysUntilBirthday(person.birthday_md, now) : null;
  return (
    <li className="flex items-center gap-3 p-3.5">
      <Link href={`/amigos/${person.id}`} className="relative shrink-0" aria-label={`Ver perfil de ${person.full_name}`}>
        <Avatar name={person.full_name} src={person.avatar_url} size={44} />
        {online && <span className="absolute bottom-0 right-0 size-3 rounded-full bg-success ring-2 ring-ink-800" aria-label="En línea" />}
      </Link>
      <Link href={`/amigos/${person.id}`} className="min-w-0 flex-1">
        <p className="flex items-center gap-1.5 truncate font-medium">
          {person.full_name || "Estudiante"}
          {bdayDays === 0 && <Cake className="size-4 text-warning" aria-label="Hoy es su cumpleaños" />}
        </p>
        <p className="truncate text-[12px] text-muted">
          {online ? <span className="text-success">En línea · </span> : null}
          {bdayDays !== null && bdayDays > 0 && bdayDays <= 7 ? `Cumpleaños en ${bdayDays} ${bdayDays === 1 ? "día" : "días"} · ` : null}
          {person.groupLabel ?? "Sin grupo"}
        </p>
      </Link>
      {showButton && <FriendButton personId={person.id} relation={person.relation} friendshipId={person.friendshipId} name={person.full_name} />}
    </li>
  );
}
