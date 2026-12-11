"use client";

import { useActionState, useMemo, useState } from "react";
import { Check, Search } from "lucide-react";
import { createChatGroup } from "@/app/(app)/mensajes/grupos/actions";
import { Avatar } from "@/components/ui/avatar";
import { Card } from "@/components/ui/card";
import { Field, Input } from "@/components/ui/field";
import { SubmitButton } from "@/components/ui/submit-button";
import { cn } from "@/lib/cn";
import type { ActionState } from "@/lib/types";

export interface FriendOption {
  id: string;
  full_name: string;
  avatar_url: string | null;
}

export function NewGroupForm({ friends }: { friends: FriendOption[] }) {
  const [state, action] = useActionState<ActionState, FormData>(createChatGroup, {});
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [q, setQ] = useState("");

  const shown = useMemo(() => {
    const t = q.trim().toLowerCase();
    return t ? friends.filter((f) => f.full_name.toLowerCase().includes(t)) : friends;
  }, [friends, q]);

  function toggle(id: string) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  return (
    <form action={action} className="flex flex-col gap-5">
      <Field label="Nombre del grupo" htmlFor="name" error={state.fieldErrors?.name}>
        <Input id="name" name="name" maxLength={60} required placeholder="Ej. Equipo de Química" autoComplete="off" />
      </Field>

      <section>
        <div className="mb-2 flex items-baseline justify-between px-1">
          <h2 className="text-[13px] font-medium text-muted">Integrantes</h2>
          <span className="text-[13px] text-muted">{selected.size} elegidos</span>
        </div>
        {friends.length > 8 && (
          <div className="relative mb-2">
            <Search className="pointer-events-none absolute left-4 top-1/2 size-4 -translate-y-1/2 text-subtle" aria-hidden />
            <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar amigo" aria-label="Buscar amigo" className="pl-11" type="search" />
          </div>
        )}
        <Card className="overflow-hidden">
          <ul className="divide-y divide-line">
            {shown.map((f) => {
              const on = selected.has(f.id);
              return (
                <li key={f.id}>
                  <label className="flex cursor-pointer items-center gap-3 p-3 hover:bg-hover">
                    <input type="checkbox" name="members" value={f.id} checked={on} onChange={() => toggle(f.id)} className="sr-only" />
                    <Avatar name={f.full_name} src={f.avatar_url} size={36} />
                    <span className="min-w-0 flex-1 truncate text-sm font-medium">{f.full_name || "Estudiante"}</span>
                    <span className={cn("flex size-6 items-center justify-center rounded-full ring-1 ring-inset transition", on ? "bg-brand-500 ring-brand-500 text-white" : "ring-line-strong")} aria-hidden>
                      {on && <Check className="size-4" />}
                    </span>
                  </label>
                </li>
              );
            })}
            {shown.length === 0 && <li className="p-4 text-center text-sm text-muted">No hay amigos con ese nombre.</li>}
          </ul>
        </Card>
      </section>

      {state.error && <p className="text-center text-[13px] text-danger" role="alert">{state.error}</p>}
      <SubmitButton disabled={selected.size === 0} pendingText="Creando…">Crear grupo</SubmitButton>
    </form>
  );
}
