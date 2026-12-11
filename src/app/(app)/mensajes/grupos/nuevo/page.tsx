import type { Metadata } from "next";
import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import { requireOnboardedProfile } from "@/lib/auth";
import { getConnections } from "@/lib/data/social";
import { PageHeader } from "@/components/ui/page-header";
import { Card } from "@/components/ui/card";
import { NewGroupForm } from "@/components/messages/new-group-form";

export const metadata: Metadata = { title: "Nuevo grupo" };

export default async function Page() {
  await requireOnboardedProfile();
  const { friends } = await getConnections();

  return (
    <>
      <Link href="/mensajes" className="mb-3 inline-flex items-center gap-1 text-sm text-muted hover:text-fg">
        <ChevronLeft className="size-4" /> Mensajes
      </Link>
      <PageHeader eyebrow="Chat con varios amigos" title="Nuevo grupo" />
      {friends.length === 0 ? (
        <Card className="p-6 text-center text-sm text-muted">
          Primero agrega amigos. <Link href="/amigos" className="font-medium text-brand-300">Buscar amigos</Link>
        </Card>
      ) : (
        <NewGroupForm friends={friends.map((f) => ({ id: f.id, full_name: f.full_name, avatar_url: f.avatar_url }))} />
      )}
    </>
  );
}
