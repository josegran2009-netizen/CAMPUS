"use client";

import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ArrowUp, Loader2 } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { markConversationRead, sendMessage } from "@/app/(app)/mensajes/actions";
import { cn } from "@/lib/cn";
import type { Message } from "@/lib/data/messages";

const timeFmt = new Intl.DateTimeFormat("es-MX", { hour: "numeric", minute: "2-digit" });
const dayFmt = new Intl.DateTimeFormat("es-MX", { weekday: "long", day: "numeric", month: "long" });

export function ChatThread({ userId, partnerId, partnerName, initial, canSend }: { userId: string; partnerId: string; partnerName: string; initial: Message[]; canSend: boolean }) {
  const supabase = useMemo(() => createClient(), []);
  const router = useRouter();
  const [messages, setMessages] = useState(initial);
  const [text, setText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const bottom = useRef<HTMLDivElement>(null);

  // Mensajes nuevos en tiempo real (RLS sólo entrega los propios).
  useEffect(() => {
    const channel = supabase
      .channel(`chat:${userId}:${partnerId}`)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "messages", filter: `recipient_id=eq.${userId}` }, (payload) => {
        const m = payload.new as Message;
        if (m.sender_id !== partnerId) return;
        setMessages((prev) => (prev.some((x) => x.id === m.id) ? prev : [...prev, m]));
        void markConversationRead(partnerId);
      })
      .subscribe();
    void markConversationRead(partnerId).then(() => router.refresh());
    return () => {
      void supabase.removeChannel(channel);
    };
  }, [supabase, userId, partnerId, router]);

  useEffect(() => {
    bottom.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages.length]);

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const body = text.trim();
    if (!body || pending) return;
    setError(null);
    start(async () => {
      const res = await sendMessage(partnerId, body);
      if (res.error) return setError(res.error);
      if (res.message) {
        setMessages((prev) => [...prev, res.message!]);
        setText("");
      }
    });
  }

  return (
    <div className="flex flex-col">
      <ol className="flex flex-col gap-1.5 pb-4" aria-label={`Conversación con ${partnerName}`} aria-live="polite">
        {messages.length === 0 && <li className="py-10 text-center text-sm text-muted">Aún no hay mensajes. ¡Saluda a {partnerName}!</li>}
        {messages.map((m, i) => {
          const mine = m.sender_id === userId;
          const d = new Date(m.created_at);
          const day = dayFmt.format(d);
          const showDay = i === 0 || dayFmt.format(new Date(messages[i - 1].created_at)) !== day;
          return (
            <li key={m.id} className="flex flex-col">
              {showDay && <p className="my-3 text-center text-[12px] text-subtle first-letter:uppercase">{day}</p>}
              <div className={cn("flex", mine ? "justify-end" : "justify-start")}>
                <div
                  className={cn(
                    "max-w-[80%] whitespace-pre-wrap break-words rounded-3xl px-4 py-2 text-[15px] leading-snug animate-fade-in",
                    mine ? "rounded-br-lg bg-brand-500 text-white" : "rounded-bl-lg bg-ink-700 text-fg",
                  )}
                >
                  {m.body}
                  <span className={cn("ml-2 inline-block translate-y-0.5 text-[11px]", mine ? "text-white/70" : "text-muted")}>{timeFmt.format(d)}</span>
                </div>
              </div>
            </li>
          );
        })}
      </ol>
      <div ref={bottom} />

      {canSend ? (
        <form onSubmit={submit} className="sticky bottom-20 z-10 mt-2 lg:bottom-4">
          {error && <p className="mb-2 text-center text-[13px] text-danger" role="alert">{error}</p>}
          <div className="flex items-end gap-2 rounded-3xl bg-ink-800/90 p-1.5 ring-1 ring-inset ring-line-strong backdrop-blur-xl">
            <textarea
              value={text}
              onChange={(e) => setText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) submit(e);
              }}
              rows={1}
              maxLength={2000}
              placeholder="Escribe un mensaje"
              aria-label="Mensaje"
              className="max-h-32 min-h-10 flex-1 resize-none bg-transparent px-3 py-2 text-[15px] text-fg placeholder:text-subtle focus:outline-none"
            />
            <button
              type="submit"
              disabled={!text.trim() || pending}
              className="flex size-10 shrink-0 items-center justify-center rounded-full bg-brand-500 text-white transition active:scale-90 disabled:opacity-40"
              aria-label="Enviar"
            >
              {pending ? <Loader2 className="size-4 animate-spin" /> : <ArrowUp className="size-5" />}
            </button>
          </div>
        </form>
      ) : (
        <p className="rounded-2xl bg-ink-800/70 p-4 text-center text-sm text-muted ring-1 ring-inset ring-line">
          Sólo puedes enviar mensajes a tus amigos.
        </p>
      )}
    </div>
  );
}
