import type { Metadata } from "next";
import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import { requireAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { PageHeader } from "@/components/ui/page-header";
import { Alert } from "@/components/ui/alert";
import { UsersDirectory, type AdminUser } from "@/components/admin/users-directory";

export const metadata: Metadata = { title: "Usuarios" };

export default async function Page() {
  const { user } = await requireAdmin();
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("admin_list_users");
  const users = (data ?? []) as AdminUser[];

  return (
    <>
      <Link href="/admin" className="mb-3 inline-flex items-center gap-1 text-sm text-muted hover:text-fg">
        <ChevronLeft className="size-4" /> Catálogo
      </Link>
      <PageHeader eyebrow="Panel administrativo" title="Usuarios registrados" />
      {error ? <Alert>No se pudo cargar la lista: {error.message}</Alert> : <UsersDirectory users={users} currentUserId={user.id} />}
    </>
  );
}
