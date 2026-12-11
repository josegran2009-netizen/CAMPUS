import { NextResponse, type NextRequest } from "next/server";
import { timingSafeEqual } from "node:crypto";
import { createAdminClient } from "@/lib/supabase/admin";
import { sendPushItems, type PushItem } from "@/lib/push/send";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function authorized(request: NextRequest) {
  const secret = process.env.CRON_SECRET;
  const header = request.headers.get("authorization") ?? "";
  if (!secret) return false;
  const a = Buffer.from(header);
  const b = Buffer.from(`Bearer ${secret}`);
  return a.length === b.length && timingSafeEqual(a, b);
}

/**
 * Llamado por Supabase (pg_cron cada minuto y pg_net al encolar algo).
 * Envía los avisos de clase que tocan y la cola de solicitudes/mensajes.
 */
async function dispatch(request: NextRequest) {
  if (!authorized(request)) return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  try {
    const supabase = createAdminClient();
    const [classes, outbox] = await Promise.all([supabase.rpc("claim_class_reminders"), supabase.rpc("claim_push_outbox", { p_limit: 500 })]);
    if (classes.error) throw new Error(classes.error.message);
    if (outbox.error) throw new Error(outbox.error.message);
    const items = [...((classes.data ?? []) as PushItem[]), ...((outbox.data ?? []) as PushItem[])];
    const result = await sendPushItems(items);
    if (new Date().getUTCMinutes() === 0) await supabase.rpc("cleanup_push");
    return NextResponse.json({ ok: true, items: items.length, ...result });
  } catch (err) {
    console.error("push dispatch", err);
    return NextResponse.json({ error: (err as Error).message }, { status: 500 });
  }
}

export const POST = dispatch;
export const GET = dispatch;
