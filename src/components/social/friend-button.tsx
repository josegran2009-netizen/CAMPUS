"use client";

import { useState, useTransition } from "react";
import { Check, Clock, Loader2, UserCheck, UserMinus, UserPlus, X } from "lucide-react";
import { removeFriendship, respondFriendRequest, sendFriendRequest } from "@/app/(app)/amigos/actions";
import { Button } from "@/components/ui/button";
import type { Relation } from "@/lib/data/social";

export function FriendButton({ personId, relation, friendshipId, name }: { personId: string; relation: Relation; friendshipId: string | null; name: string }) {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [confirm, setConfirm] = useState(false);

  const run = (fn: () => Promise<{ error?: string }>) =>
    start(async () => {
      setError(null);
      const res = await fn();
      if (res.error) setError(res.error);
      setConfirm(false);
    });

  const spinner = pending ? <Loader2 className="size-4 animate-spin" /> : null;
  let content: React.ReactNode = null;

  if (relation === "none") {
    content = (
      <Button size="sm" disabled={pending} onClick={() => run(() => sendFriendRequest(personId))} aria-label={`Agregar a ${name}`}>
        {spinner ?? <UserPlus className="size-4" />} Agregar
      </Button>
    );
  } else if (relation === "outgoing" && friendshipId) {
    content = (
      <Button size="sm" variant="secondary" disabled={pending} onClick={() => run(() => removeFriendship(friendshipId))} aria-label={`Cancelar solicitud a ${name}`}>
        {spinner ?? <Clock className="size-4" />} Cancelar
      </Button>
    );
  } else if (relation === "incoming" && friendshipId) {
    content = (
      <div className="flex gap-1.5">
        <Button size="sm" disabled={pending} onClick={() => run(() => respondFriendRequest(friendshipId, true))} aria-label={`Aceptar a ${name}`}>
          {spinner ?? <Check className="size-4" />} Aceptar
        </Button>
        <Button size="sm" variant="ghost" disabled={pending} onClick={() => run(() => respondFriendRequest(friendshipId, false))} aria-label={`Rechazar a ${name}`}>
          <X className="size-4" />
        </Button>
      </div>
    );
  } else if (relation === "friends" && friendshipId) {
    content = confirm ? (
      <div className="flex gap-1.5">
        <Button size="sm" variant="danger" disabled={pending} onClick={() => run(() => removeFriendship(friendshipId))}>
          {spinner ?? <UserMinus className="size-4" />} Eliminar
        </Button>
        <Button size="sm" variant="ghost" onClick={() => setConfirm(false)} aria-label="Cancelar"><X className="size-4" /></Button>
      </div>
    ) : (
      <Button size="sm" variant="secondary" onClick={() => setConfirm(true)} aria-label={`Opciones de amistad con ${name}`}>
        <UserCheck className="size-4 text-success" /> Amigos
      </Button>
    );
  }

  return (
    <div className="flex flex-col items-end gap-1">
      {content}
      {error && <p className="max-w-48 text-right text-[12px] text-danger" role="alert">{error}</p>}
    </div>
  );
}
