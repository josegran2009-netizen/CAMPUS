"use client";

import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ArrowUp, Loader2 } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { markGroupRead, sendGroupMessage } from "@/app/(app)/mensajes/grupos/actions";
import { Avatar } from "@/components/ui/avatar";
import { cn } from "@/lib/cn";
import type { ChatGroupPerson, GroupMessage } from "@/lib/data/group-chats";

const timeFmt = new Intl.DateTimeFormat("es-MX", { hour: "numeric", minute: "2-digit" });
const dayFmt = new Intl.DateTimeFormat("es-MX", { weekday: "long", day: "numeric", month: "long" });

export function GroupChatThread({ userId, groupId, groupName, people, initial }: { userId: string; groupId: string; groupName: string; people: ChatGroupPerson[]; initial: GroupMessage[] }) {
  const supabase = useMemo(() => createClient(), []);
  const router = useRouter();
  const [messages, setMessages] = useState(initial);
  const [text, setText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const bottom = useRef<HTMLDivElement>(null);
  const byId = useMemo(() => new Map(people.map((p) => [p.id, p])), [people]);

  // Mensajes nuevos en tiempo real (RLS sólo entrega los de grupos donde estás).
  useEffect(() => {
    const channel = supabase
      .channel(`group:${groupId}`)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "group_messages", filter: `group_id=eq.${groupId}` }, (payload) => {
        const m = payload.new as GroupMessage;
        if (m.sender_id === userId) return;
        setMessages((prev) => (prev.some((x) => x.id === m.id) ? prev : [...prev, m]));
        void markGroupRead(groupId);
      })
      .subscribe();
    void markGroupRead(groupId).then(() => router.refresh());
    return () => {
      void supabase.removeChannel(channel);
    };
  }, [supabase, userId, groupId, router]);

  useEffect(() => {
    bottom.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages.length]);

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const body = text.trim();
    if (!body || pending) return;
    setError(null);
    start(async () => {
      const res = await sendGroupMessage(groupId, body);
      if (res.error) return setError(res.error);
      if (res.message) {
        setMessages((prev) => [...prev, res.message!]);
        setText("");
      }
    });
  }

  return (
    <div className="flex flex-col">
      <ol className="flex flex-col gap-1.5 pb-4" aria-label={`Chat del grupo ${groupName}`} aria-live="polite">
        {messages.length === 0 && <li className="py-10 text-center text-sm text-muted">Aún no hay mensajes. ¡Saluda al grupo!</li>}
        {messages.map((m, i) => {
          const mine = m.sender_id === userId;
          const d = new Date(m.created_at);
          const day = dayFmt.format(d);
          const prev = messages[i - 1];
          const showDay = i === 0 || dayFmt.format(new Date(prev.created_at)) !== day;
          // Nombre y foto sólo en el primer mensaje seguido de cada persona.
          const firstOfRun = showDay || prev.sender_id !== m.sender_id;
          const who = m.sender_id ? byId.get(m.sender_id) : undefined;
          const name = who?.full_name || (m.sender_id ? "Ex integrante" : "Cuenta borrada");
          return (
            <li key={m.id} className="flex flex-col">
              {showDay && <p className="my-3 text-center text-[12px] text-subtle first-letter:uppercase">{day}</p>}
              <div className={cn("flex items-end gap-2", mine ? "justify-end" : "justify-start", firstOfRun && i > 0 && "mt-2")}>
                {!mine && (firstOfRun ? <Avatar name={name} src={who?.avatar_url} size={28} /> : <span className="w-7 shrink-0" aria-hidden />)}
                <div
                  className={cn(
                    "max-w-[78%] whitespace-pre-wrap break-words rounded-3xl px-4 py-2 text-[15px] leading-snug animate-fade-in",
                    mine ? "rounded-br-lg bg-brand-500 text-white" : "rounded-bl-lg bg-ink-700 text-fg",
                  )}
                >
                  {!mine && firstOfRun && <span className="mb-0.5 block text-[12px] font-semibold text-brand-300">{name.split(" ")[0]}</span>}
                  {m.body}
                  <span className={cn("ml-2 inline-block translate-y-0.5 text-[11px]", mine ? "text-white/70" : "text-muted")}>{timeFmt.format(d)}</span>
                </div>
              </div>
            </li>
          );
        })}
      </ol>
      <div ref={bottom} />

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
            placeholder="Escribe al grupo"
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
    </div>
  );
}
