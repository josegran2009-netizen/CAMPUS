import type { Metadata } from "next";
import Link from "next/link";
import { Bell, CalendarClock, ChevronRight, Users } from "lucide-react";
import { requireAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { PageHeader } from "@/components/ui/page-header";
import { Card } from "@/components/ui/card";
import { Alert } from "@/components/ui/alert";
import { CatalogForm } from "@/components/admin/catalog-form";
import { BulkBachilleratos } from "@/components/admin/bulk-bachilleratos";
import { naturalCompare } from "@/lib/sort";
import { SHIFTS, type Shift } from "@/lib/types";

export const metadata: Metadata = { title: "Administración" };

interface Tree {
  id: string;
  name: string;
  short_name: string | null;
  campuses: {
    id: string;
    name: string;
    city: string | null;
    semesters: { id: string; number: number; name: string; groups: { id: string; name: string; shift: Shift; schedules: { id: string }[] }[] }[];
  }[];
}

export default async function Page() {
  await requireAdmin();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("schools")
    .select("id, name, short_name, campuses(id, name, city, semesters(id, number, name, groups(id, name, shift, schedules(id))))")
    .order("name");
  const schools = (data ?? []) as unknown as Tree[];

  return (
    <>
      <PageHeader
        eyebrow="Panel administrativo"
        title="Catálogo escolar"
        action={
          <div className="flex gap-2">
            <Link href="/admin/usuarios" className="inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-[13px] font-medium text-brand-300 ring-1 ring-inset ring-line hover:bg-hover">
              <Users className="size-4" /> Usuarios
            </Link>
            <Link href="/admin/notificaciones" className="inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-[13px] font-medium text-brand-300 ring-1 ring-inset ring-line hover:bg-hover" aria-label="Notificaciones">
              <Bell className="size-4" /> <span className="hidden sm:inline">Notificaciones</span>
            </Link>
          </div>
        }
      />
      {error && <Alert className="mb-4">No se pudo cargar el catálogo: {error.message}</Alert>}
      <p className="mb-5 text-sm text-muted">
        Registra los bachilleratos, sus semestres y grupos. Los estudiantes los verán al configurar su cuenta. Desde cada grupo puedes cargar su horario oficial.
      </p>

      <div className="flex flex-col gap-4">
        {schools.map((s) => (
          <Card key={s.id} className="p-4 animate-fade-up">
            <h2 className="font-semibold">{s.short_name ? `${s.short_name} · ${s.name}` : s.name}</h2>
            <div className="mt-3 flex flex-col gap-3 border-l border-line pl-4">
              {[...s.campuses].sort((a, b) => naturalCompare(a.name, b.name)).map((c) => (
                <details key={c.id} className="group/campus">
                  <summary className="flex cursor-pointer list-none items-center gap-2 rounded-xl px-2 py-2 text-sm font-medium hover:bg-hover">
                    <ChevronRight className="size-4 text-subtle transition-transform group-open/campus:rotate-90" aria-hidden />
                    <span className="flex-1">{c.name}{c.city ? <span className="text-muted"> · {c.city}</span> : null}</span>
                    <span className="text-[12px] text-muted">
                      {c.semesters.reduce((n, sem) => n + sem.groups.length, 0)} grupos
                    </span>
                  </summary>
                  <div className="mt-2 flex flex-col gap-2 border-l border-line pl-4">
                    {[...c.semesters].sort((a, b) => a.number - b.number).map((sem) => (
                      <div key={sem.id}>
                        <p className="text-[13px] font-medium text-muted">{sem.name}</p>
                        <ul className="mt-1.5 flex flex-col gap-1.5">
                          {[...sem.groups].sort((a, b) => naturalCompare(a.name, b.name)).map((g) => (
                            <li key={g.id}>
                              <Link href={`/admin/horarios/${g.id}`} className="flex items-center gap-3 rounded-xl bg-ink-850 px-3 py-2.5 ring-1 ring-inset ring-line hover:bg-ink-700">
                                <CalendarClock className="size-4 text-brand-300" aria-hidden />
                                <span className="flex-1 text-sm">
                                  Grupo {g.name} <span className="text-muted">· {SHIFTS.find((x) => x.value === g.shift)?.label}</span>
                                </span>
                                <span className={g.schedules.length ? "text-[12px] text-success" : "text-[12px] text-warning"}>
                                  {g.schedules.length ? "Con horario" : "Sin horario"}
                                </span>
                                <ChevronRight className="size-4 text-subtle" aria-hidden />
                              </Link>
                            </li>
                          ))}
                        </ul>
                        <CatalogForm kind="group" parentField="semester_id" parentId={sem.id} />
                      </div>
                    ))}
                    <CatalogForm kind="semester" parentField="campus_id" parentId={c.id} />
                  </div>
                </details>
              ))}
              <CatalogForm kind="campus" parentField="school_id" parentId={s.id} />
              <BulkBachilleratos schoolId={s.id} />
            </div>
          </Card>
        ))}
        {schools.length === 0 && (
          <Card className="p-4">
            <CatalogForm kind="school" />
          </Card>
        )}
      </div>
    </>
  );
}
