import "server-only";
import { sendNotification, setVapidDetails } from "web-push";
import { createAdminClient } from "@/lib/supabase/admin";

export interface PushItem {
  user_id: string;
  title: string;
  body: string | null;
  url: string | null;
  tag: string | null;
}

let configured = false;
function configure() {
  if (configured) return;
  const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  const privateKey = process.env.VAPID_PRIVATE_KEY;
  if (!publicKey || !privateKey) throw new Error("Faltan NEXT_PUBLIC_VAPID_PUBLIC_KEY y VAPID_PRIVATE_KEY.");
  setVapidDetails(process.env.VAPID_SUBJECT || "mailto:soporte@campus.app", publicKey, privateKey);
  configured = true;
}

/** Envía cada aviso a todos los dispositivos de su usuario. Borra suscripciones caducadas. */
export async function sendPushItems(items: PushItem[]) {
  if (!items.length) return { sent: 0, failed: 0, removed: 0 };
  configure();
  const supabase = createAdminClient();
  const userIds = [...new Set(items.map((i) => i.user_id))];
  const { data: subs, error } = await supabase.from("push_subscriptions").select("id, user_id, endpoint, p256dh, auth").in("user_id", userIds);
  if (error) throw new Error(`No se pudieron leer las suscripciones: ${error.message}`);

  const gone: string[] = [];
  let sent = 0;
  let failed = 0;
  await Promise.all(
    items.flatMap((item) =>
      (subs ?? [])
        .filter((s) => s.user_id === item.user_id)
        .map(async (s) => {
          try {
            await sendNotification(
              { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
              JSON.stringify({ title: item.title, body: item.body, url: item.url ?? "/inicio", tag: item.tag }),
              { TTL: 600, urgency: "high" },
            );
            sent++;
          } catch (err) {
            const status = (err as { statusCode?: number }).statusCode;
            if (status === 404 || status === 410) gone.push(s.id);
            else failed++;
          }
        }),
    ),
  );
  if (gone.length) await supabase.from("push_subscriptions").delete().in("id", gone);
  return { sent, failed, removed: gone.length };
}
