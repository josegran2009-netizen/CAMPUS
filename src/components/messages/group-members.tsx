"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Crown, Loader2, LogOut, UserMinus, UserPlus, Users } from "lucide-react";
import { addGroupMembers, leaveGroup, removeGroupMember } from "@/app/(app)/mensajes/grupos/actions";
import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import type { ChatGroupPerson } from "@/lib/data/group-chats";
import type { FriendOption } from "@/components/messages/new-group-form";

/** Integrantes del grupo: ver, agregar amigos, quitar (dueño) y salir. */
export function GroupMembers({
  userId,
  groupId,
  people,
  friendsNotInGroup,
}: {
  userId: string;
  groupId: string;
  people: ChatGroupPerson[];
  friendsNotInGroup: FriendOption[];
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const iAmOwner = people.some((p) => p.id === userId && p.is_owner);

  function run(key: string, fn: () => Promise<{ error?: string } | void>) {
    setError(null);
    setBusy(key);
    start(async () => {
      const res = await fn();
      setBusy(null);
      if (res && res.error) setError(res.error);
      else router.refresh();
    });
  }

  return (
    <details className="group/m mb-4 rounded-2xl bg-ink-800/70 ring-1 ring-inset ring-line">
      <summary className="flex cursor-pointer list-none items-center gap-2 px-4 py-3 text-[14px] font-medium hover:bg-hover">
        <Users className="size-4 text-brand-300" aria-hidden />
        <span className="flex-1">Integrantes ({people.length})</span>
        <span className="text-[12px] text-muted group-open/m:hidden">Ver</span>
      </summary>
      <div className="flex flex-col gap-3 px-4 pb-4">
        {error && <p className="text-[13px] text-danger" role="alert">{error}</p>}
        <ul className="divide-y divide-line overflow-hidden rounded-2xl bg-ink-850 ring-1 ring-inset ring-line">
          {people.map((p) => (
            <li key={p.id} className="flex items-center gap-3 p-2.5">
              <Avatar name={p.full_name} src={p.avatar_url} size={32} />
              <span className="min-w-0 flex-1 truncate text-sm">
                {p.full_name || "Estudiante"}
                {p.id === userId && <span className="text-muted"> (tú)</span>}
              </span>
              {p.is_owner && <Crown className="size-4 text-warning" aria-label="Creador del grupo" />}
              {iAmOwner && p.id !== userId && (
                <button
                  type="button"
                  disabled={pending}
                  onClick={() => window.confirm(`¿Quitar a ${p.full_name || "este integrante"} del grupo?`) && run(p.id, () => removeGroupMember(groupId, p.id))}
                  className="rounded-full p-1.5 text-subtle hover:bg-danger/10 hover:text-danger disabled:opacity-40"
                  aria-label={`Quitar a ${p.full_name}`}
                >
                  {busy === p.id ? <Loader2 className="size-4 animate-spin" /> : <UserMinus className="size-4" />}
                </button>
              )}
            </li>
          ))}
        </ul>

        {friendsNotInGroup.length > 0 &&
          (adding ? (
            <div className="flex flex-col gap-2">
              <p className="px-1 text-[13px] font-medium text-muted">Agregar amigos</p>
              <ul className="max-h-60 divide-y divide-line overflow-y-auto rounded-2xl bg-ink-850 ring-1 ring-inset ring-line">
                {friendsNotInGroup.map((f) => (
                  <li key={f.id}>
                    <label className="flex cursor-pointer items-center gap-3 p-2.5 hover:bg-hover">
                      <input
                        type="checkbox"
                        className="size-4 accent-[var(--color-brand-500)]"
                        checked={picked.has(f.id)}
                        onChange={() =>
                          setPicked((prev) => {
                            const n = new Set(prev);
                            if (n.has(f.id)) n.delete(f.id);
                            else n.add(f.id);
                            return n;
                          })
                        }
                      />
                      <Avatar name={f.full_name} src={f.avatar_url} size={28} />
                      <span className="truncate text-sm">{f.full_name}</span>
                    </label>
                  </li>
                ))}
              </ul>
              <div className="flex gap-2">
                <Button size="sm" variant="ghost" onClick={() => { setAdding(false); setPicked(new Set()); }}>Cancelar</Button>
                <Button
                  size="sm"
                  disabled={pending || picked.size === 0}
                  onClick={() => run("add", async () => { const r = await addGroupMembers(groupId, [...picked]); if (!r.error) { setAdding(false); setPicked(new Set()); } return r; })}
                >
                  {busy === "add" && <Loader2 className="size-4 animate-spin" />} Agregar {picked.size || ""}
                </Button>
              </div>
            </div>
          ) : (
            <Button size="sm" variant="secondary" onClick={() => setAdding(true)} className="self-start">
              <UserPlus className="size-4" /> Agregar amigos
            </Button>
          ))}

        <Button
          size="sm"
          variant="danger"
          className="self-start"
          disabled={pending}
          onClick={() => window.confirm("¿Salir de este grupo? Ya no verás sus mensajes.") && run("leave", () => leaveGroup(groupId))}
        >
          {busy === "leave" ? <Loader2 className="size-4 animate-spin" /> : <LogOut className="size-4" />} Salir del grupo
        </Button>
      </div>
    </details>
  );
}
