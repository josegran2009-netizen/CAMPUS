import type { Metadata } from "next";
import Link from "next/link";
import { CheckCircle2, ChevronLeft, CircleAlert } from "lucide-react";
import { requireAdmin } from "@/lib/auth";
import { pushStatus } from "@/lib/push/config";
import { PageHeader } from "@/components/ui/page-header";
import { Card } from "@/components/ui/card";
import { VapidGenerator } from "@/components/admin/vapid-generator";

export const metadata: Metadata = { title: "Notificaciones" };

export default async function Page() {
  await requireAdmin();
  const s = pushStatus();
  const items = [
    { ok: s.publicKey, label: "NEXT_PUBLIC_VAPID_PUBLIC_KEY" },
    { ok: s.privateKey, label: "VAPID_PRIVATE_KEY" },
    { ok: s.serviceRole, label: "SUPABASE_SERVICE_ROLE_KEY" },
    { ok: s.cronSecret, label: "CRON_SECRET" },
  ];
  return (
    <>
      <Link href="/admin" className="mb-3 inline-flex items-center gap-1 text-sm text-muted hover:text-fg">
        <ChevronLeft className="size-4" /> Catálogo
      </Link>
      <PageHeader eyebrow="Panel administrativo" title="Notificaciones push" />
      <div className="flex flex-col gap-4">
        <Card className="p-5">
          <h2 className="mb-3 font-semibold">Variables en Vercel</h2>
          <ul className="flex flex-col gap-2">
            {items.map((i) => (
              <li key={i.label} className="flex items-center gap-2 text-sm">
                {i.ok ? <CheckCircle2 className="size-4 text-success" /> : <CircleAlert className="size-4 text-warning" />}
                <span className="font-mono text-[13px]">{i.label}</span>
                <span className="text-muted">{i.ok ? "configurada" : "falta"}</span>
              </li>
            ))}
          </ul>
          <p className="mt-3 text-[12px] text-subtle">Después de agregar o cambiar variables en Vercel, vuelve a desplegar (Deployments → ⋯ → Redeploy).</p>
        </Card>
        <Card className="p-5">
          <h2 className="mb-1 font-semibold">Llaves VAPID</h2>
          <p className="mb-4 text-[13px] text-muted">Se generan aquí mismo, en tu navegador. Hazlo una sola vez: si las cambias, cada usuario tendrá que volver a activar sus notificaciones.</p>
          <VapidGenerator />
        </Card>
      </div>
    </>
  );
}
