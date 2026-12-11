"use client";

import { useEffect, useMemo } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

/** Actualiza la lista de conversaciones (y el contador) cuando llega un mensaje. */
export function MessagesRefresh({ userId }: { userId: string }) {
  const router = useRouter();
  const supabase = useMemo(() => createClient(), []);
  useEffect(() => {
    const channel = supabase
      .channel(`inbox:${userId}`)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "messages", filter: `recipient_id=eq.${userId}` }, () => router.refresh())
      // Chats de grupo: RLS sólo entrega mensajes de grupos donde estás.
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "group_messages" }, (payload) => {
        if ((payload.new as { sender_id?: string }).sender_id !== userId) router.refresh();
      })
      .subscribe();
    return () => {
      void supabase.removeChannel(channel);
    };
  }, [router, supabase, userId]);
  return null;
}
