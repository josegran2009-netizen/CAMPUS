"use client";

import { useOnline } from "@/components/realtime/presence";

export function OnlineBadge({ id }: { id: string }) {
  const online = useOnline(id);
  return (
    <span className="inline-flex items-center gap-1.5">
      <span className={online ? "size-2 rounded-full bg-success" : "size-2 rounded-full bg-subtle"} aria-hidden />
      {online ? "En línea" : "Desconectado"}
    </span>
  );
}
