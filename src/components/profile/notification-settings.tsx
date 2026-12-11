"use client";

import { useEffect, useState, useTransition } from "react";
import { Bell, BellOff, Loader2, Send, Share } from "lucide-react";
import { deletePushSubscription, savePushSubscription, sendTestPush, updateNotificationPrefs } from "@/app/(app)/perfil/actions";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/field";
import { Alert } from "@/components/ui/alert";
import { cn } from "@/lib/cn";

type Support = "checking" | "unsupported" | "ios-install" | "ready";

function urlBase64ToUint8Array(base64: string) {
  const padding = "=".repeat((4 - (base64.length % 4)) % 4);
  const raw = atob((base64 + padding).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

interface Prefs {
  notify_classes: boolean;
  notify_minutes_before: number;
  notify_friends: boolean;
  notify_messages: boolean;
}

export function NotificationSettings({ initial }: { initial: Prefs }) {
  const vapid = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  const [support, setSupport] = useState<Support>("checking");
  const [subscribed, setSubscribed] = useState(false);
  const [permission, setPermission] = useState<NotificationPermission>("default");
  const [prefs, setPrefs] = useState(initial);
  const [msg, setMsg] = useState<{ tone: "error" | "success"; text: string } | null>(null);
  const [pending, start] = useTransition();

  useEffect(() => {
    (async () => {
      const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
      const standalone = window.matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
      if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) {
        setSupport(isIOS && !standalone ? "ios-install" : "unsupported");
        return;
      }
      if (isIOS && !standalone) {
        setSupport("ios-install");
        return;
      }
      setPermission(Notification.permission);
      const reg = await navigator.serviceWorker.getRegistration();
      const sub = await reg?.pushManager.getSubscription();
      setSubscribed(Boolean(sub));
      setSupport("ready");
    })();
  }, []);

  function enable() {
    setMsg(null);
    start(async () => {
      try {
        if (!vapid) throw new Error("Falta configurar la llave pública (NEXT_PUBLIC_VAPID_PUBLIC_KEY).");
        const perm = await Notification.requestPermission();
        setPermission(perm);
        if (perm !== "granted") throw new Error("No diste permiso. Puedes activarlo en los ajustes del navegador.");
        const reg = (await navigator.serviceWorker.getRegistration()) ?? (await navigator.serviceWorker.register("/sw.js"));
        await navigator.serviceWorker.ready;
        const sub =
          (await reg.pushManager.getSubscription()) ??
          (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlBase64ToUint8Array(vapid) }));
        const res = await savePushSubscription(sub.toJSON(), navigator.userAgent);
        if (res.error) throw new Error(res.error);
        setSubscribed(true);
        setMsg({ tone: "success", text: "Listo. Te avisaremos en este dispositivo." });
      } catch (err) {
        setMsg({ tone: "error", text: (err as Error).message || "No se pudieron activar las notificaciones." });
      }
    });
  }

  function disable() {
    setMsg(null);
    start(async () => {
      const reg = await navigator.serviceWorker.getRegistration();
      const sub = await reg?.pushManager.getSubscription();
      if (sub) {
        await deletePushSubscription(sub.endpoint);
        await sub.unsubscribe();
      }
      setSubscribed(false);
    });
  }

  function save(next: Prefs) {
    setPrefs(next);
    start(async () => {
      const res = await updateNotificationPrefs(next);
      if (res.error) setMsg({ tone: "error", text: res.error });
    });
  }

  function test() {
    setMsg(null);
    start(async () => {
      const res = await sendTestPush();
      setMsg(res.error ? { tone: "error", text: res.error } : { tone: "success", text: res.message ?? "Enviada." });
    });
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-start gap-3">
        <span className={cn("flex size-10 shrink-0 items-center justify-center rounded-2xl", subscribed ? "bg-success/15 text-success" : "bg-brand-500/15 text-brand-300")}>
          {subscribed ? <Bell className="size-5" /> : <BellOff className="size-5" />}
        </span>
        <div className="flex-1">
          <h2 className="font-semibold">Notificaciones</h2>
          <p className="text-[13px] text-muted">
            {support === "checking" && "Revisando tu dispositivo…"}
            {support === "unsupported" && "Este navegador no permite notificaciones push."}
            {support === "ios-install" && "En iPhone primero instala CAMPUS en tu pantalla de inicio."}
            {support === "ready" && (subscribed ? "Activadas en este dispositivo." : permission === "denied" ? "Bloqueadas en los ajustes del navegador." : "Desactivadas en este dispositivo.")}
          </p>
        </div>
      </div>

      {support === "ios-install" && (
        <div className="rounded-2xl bg-ink-850 p-4 text-[13px] text-muted ring-1 ring-inset ring-line">
          <p className="flex items-center gap-1.5 font-medium text-fg"><Share className="size-4" /> Cómo activarlas en iPhone (iOS 16.4 o más reciente)</p>
          <ol className="mt-2 list-decimal space-y-1 pl-5">
            <li>Abre CAMPUS en Safari.</li>
            <li>Toca Compartir y luego “Agregar a pantalla de inicio”.</li>
            <li>Abre CAMPUS desde el ícono nuevo y regresa a Perfil para activarlas.</li>
          </ol>
        </div>
      )}

      {support === "ready" && (
        <div className="flex flex-wrap gap-2">
          {subscribed ? (
            <>
              <Button size="sm" variant="secondary" onClick={test} disabled={pending}>
                {pending ? <Loader2 className="size-4 animate-spin" /> : <Send className="size-4" />} Enviar prueba
              </Button>
              <Button size="sm" variant="ghost" onClick={disable} disabled={pending}>Desactivar aquí</Button>
            </>
          ) : (
            <Button size="sm" onClick={enable} disabled={pending || permission === "denied"}>
              {pending ? <Loader2 className="size-4 animate-spin" /> : <Bell className="size-4" />} Activar notificaciones
            </Button>
          )}
        </div>
      )}

      {msg && <Alert tone={msg.tone}>{msg.text}</Alert>}

      <div className="divide-y divide-line">
        <Row title="Antes de cada clase" text="Qué clase sigue, a qué hora empieza y termina.">
          <div className="flex items-center gap-2">
            <Select
              aria-label="Minutos de anticipación"
              value={String(prefs.notify_minutes_before)}
              disabled={!prefs.notify_classes}
              onChange={(e) => save({ ...prefs, notify_minutes_before: Number(e.target.value) })}
              className="h-9 w-[92px] rounded-xl px-3 text-[13px]"
            >
              {[1, 3, 5, 10, 15].map((m) => <option key={m} value={m}>{m} min</option>)}
            </Select>
            <Switch checked={prefs.notify_classes} onChange={(v) => save({ ...prefs, notify_classes: v })} label="Avisos de clase" />
          </div>
        </Row>
        <Row title="Solicitudes de amistad" text="Cuando alguien te agrega o acepta tu solicitud.">
          <Switch checked={prefs.notify_friends} onChange={(v) => save({ ...prefs, notify_friends: v })} label="Avisos de amistad" />
        </Row>
        <Row title="Mensajes" text="Cuando un amigo te escribe.">
          <Switch checked={prefs.notify_messages} onChange={(v) => save({ ...prefs, notify_messages: v })} label="Avisos de mensajes" />
        </Row>
      </div>
    </div>
  );
}

function Row({ title, text, children }: { title: string; text: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-4 py-3">
      <div>
        <p className="text-sm font-medium">{title}</p>
        <p className="text-[12px] text-muted">{text}</p>
      </div>
      {children}
    </div>
  );
}

function Switch({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className={cn("relative h-7 w-12 shrink-0 rounded-full transition-colors", checked ? "bg-brand-500" : "bg-ink-600")}
    >
      <span className={cn("absolute left-0.5 top-0.5 size-6 rounded-full bg-white shadow transition-transform", checked && "translate-x-5")} />
    </button>
  );
}
