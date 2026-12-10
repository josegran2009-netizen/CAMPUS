"use client";

import { createContext, useContext, useEffect, useMemo, useState } from "react";
import { createClient } from "@/lib/supabase/client";

const PresenceContext = createContext<Set<string>>(new Set());

/**
 * Presencia en tiempo real (Supabase Realtime). Cada sesión abierta anuncia
 * sólo su id de usuario; la UI únicamente lo muestra para amigos.
 */
export function PresenceProvider({ userId, children }: { userId: string; children: React.ReactNode }) {
  const supabase = useMemo(() => createClient(), []);
  const [online, setOnline] = useState<Set<string>>(new Set());

  useEffect(() => {
    const channel = supabase.channel("campus:online", { config: { presence: { key: userId } } });
    channel
      .on("presence", { event: "sync" }, () => {
        setOnline(new Set(Object.keys(channel.presenceState())));
      })
      .subscribe((status) => {
        if (status === "SUBSCRIBED") void channel.track({ at: Date.now() });
      });
    return () => {
      void supabase.removeChannel(channel);
    };
  }, [supabase, userId]);

  return <PresenceContext value={online}>{children}</PresenceContext>;
}

export function useOnline(id: string) {
  return useContext(PresenceContext).has(id);
}

export function useOnlineSet() {
  return useContext(PresenceContext);
}
