"use client";

import { useMemo, useState } from "react";
import { ChevronRight, Search } from "lucide-react";
import { Avatar } from "@/components/ui/avatar";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/field";
import { naturalCompare } from "@/lib/sort";

export interface AdminUser {
  id: string;
  full_name: string;
  email: string;
  avatar_url: string | null;
  role: "student" | "teacher" | "admin";
  shift: string | null;
  campus_name: string | null;
  semester_number: number | null;
  group_name: string | null;
  onboarded: boolean;
  created_at: string;
  last_sign_in_at: string | null;
}

const ROLE = { student: "Estudiante", teacher: "Profesor", admin: "Admin" } as const;
const dateFmt = new Intl.DateTimeFormat("es-MX", { day: "numeric", month: "short", year: "numeric" });
const NO_CAMPUS = "Sin bachillerato";

export function UsersDirectory({ users }: { users: AdminUser[] }) {
  const [q, setQ] = useState("");

  const filtered = useMemo(() => {
    const term = q.trim().toLowerCase();
    if (!term) return users;
    return users.filter((u) => u.full_name.toLowerCase().includes(term) || u.email.toLowerCase().includes(term));
  }, [q, users]);

  // Bachillerato → grupo (con semestre) → alumnos
  const tree = useMemo(() => {
    const campuses = new Map<string, Map<string, AdminUser[]>>();
    for (const u of filtered) {
      const campus = u.campus_name ?? NO_CAMPUS;
      const group = u.group_name ? `${u.semester_number ?? "?"}° semestre · Grupo ${u.group_name}` : u.semester_number ? `${u.semester_number}° semestre · Sin grupo` : "Sin grupo";
      if (!campuses.has(campus)) campuses.set(campus, new Map());
      const groups = campuses.get(campus)!;
      if (!groups.has(group)) groups.set(group, []);
      groups.get(group)!.push(u);
    }
    return [...campuses.entries()]
      .sort(([a], [b]) => (a === NO_CAMPUS ? 1 : b === NO_CAMPUS ? -1 : naturalCompare(a, b)))
      .map(([campus, groups]) => ({
        campus,
        total: [...groups.values()].reduce((n, l) => n + l.length, 0),
        groups: [...groups.entries()].sort(([a], [b]) => naturalCompare(a, b)),
      }));
  }, [filtered]);

  return (
    <div className="flex flex-col gap-4">
      <div className="relative">
        <Search className="pointer-events-none absolute left-4 top-1/2 size-4 -translate-y-1/2 text-subtle" aria-hidden />
        <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar por nombre o correo" aria-label="Buscar usuarios" className="pl-11" type="search" />
      </div>
      <p className="px-1 text-[13px] text-muted">
        {filtered.length} de {users.length} usuarios
      </p>

      {tree.length === 0 && <Card className="p-6 text-center text-sm text-muted">No hay usuarios que coincidan.</Card>}

      {tree.map(({ campus, total, groups }) => (
        <Card key={campus} className="overflow-hidden">
          <details open={tree.length <= 3 || Boolean(q)} className="group/c">
            <summary className="flex cursor-pointer list-none items-center gap-2 p-4 hover:bg-hover">
              <ChevronRight className="size-4 text-subtle transition-transform group-open/c:rotate-90" aria-hidden />
              <span className="flex-1 font-semibold">{campus}</span>
              <span className="rounded-full bg-brand-500/15 px-2 py-0.5 text-[12px] font-medium text-brand-300">{total}</span>
            </summary>
            <div className="flex flex-col gap-4 px-4 pb-4">
              {groups.map(([group, list]) => (
                <section key={group}>
                  <h3 className="mb-2 flex items-baseline justify-between px-1 text-[13px] font-medium text-muted">
                    <span>{group}</span>
                    <span>{list.length}</span>
                  </h3>
                  <ul className="divide-y divide-line overflow-hidden rounded-2xl bg-ink-850 ring-1 ring-inset ring-line">
                    {[...list].sort((a, b) => naturalCompare(a.full_name, b.full_name)).map((u) => (
                      <li key={u.id} className="flex items-center gap-3 p-3">
                        <Avatar name={u.full_name || u.email} src={u.avatar_url} size={36} />
                        <div className="min-w-0 flex-1">
                          <p className="flex flex-wrap items-center gap-1.5 text-sm font-medium">
                            <span className="truncate">{u.full_name || "Sin nombre"}</span>
                            {u.role !== "student" && <span className="rounded-full bg-cyan-glow/15 px-1.5 text-[11px] text-cyan-glow">{ROLE[u.role]}</span>}
                            {!u.onboarded && <span className="rounded-full bg-warning/15 px-1.5 text-[11px] text-warning">Registro incompleto</span>}
                          </p>
                          <p className="truncate text-[12px] text-muted">{u.email}</p>
                        </div>
                        <div className="hidden shrink-0 text-right text-[12px] text-subtle sm:block">
                          <p className="first-letter:uppercase">{u.shift ?? "—"}</p>
                          <p>Desde {dateFmt.format(new Date(u.created_at))}</p>
                        </div>
                      </li>
                    ))}
                  </ul>
                </section>
              ))}
            </div>
          </details>
        </Card>
      ))}
    </div>
  );
}
