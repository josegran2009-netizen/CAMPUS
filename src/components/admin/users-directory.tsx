"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ChevronRight, Loader2, Search, Trash2 } from "lucide-react";
import { deleteUserAccount } from "@/app/(app)/admin/actions";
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

export function UsersDirectory({ users, currentUserId }: { users: AdminUser[]; currentUserId: string }) {
  const [q, setQ] = useState("");
  const router = useRouter();
  const [pending, start] = useTransition();
  const [deleting, setDeleting] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ tone: "error" | "ok"; text: string } | null>(null);

  function remove(u: AdminUser) {
    const who = u.full_name || u.email;
    const ok = window.confirm(
      `¿Borrar la cuenta de ${who} (${u.email})?\n\nSe borran para siempre su perfil, horario personal, amistades, mensajes y foto. No se puede deshacer.`,
    );
    if (!ok) return;
    setNotice(null);
    setDeleting(u.id);
    start(async () => {
      const res = await deleteUserAccount(u.id);
      setDeleting(null);
      if (res.error) setNotice({ tone: "error", text: res.error });
      else {
        setNotice({ tone: "ok", text: `Se borró la cuenta de ${who}.` });
        router.refresh();
      }
    });
  }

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
      {notice && (
        <p role={notice.tone === "error" ? "alert" : "status"} className={notice.tone === "error" ? "rounded-xl bg-danger/10 px-3 py-2 text-[13px] text-danger" : "rounded-xl bg-success/10 px-3 py-2 text-[13px] text-success"}>
          {notice.text}
        </p>
      )}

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
                        {u.id !== currentUserId && u.role !== "admin" && (
                          <button
                            type="button"
                            onClick={() => remove(u)}
                            disabled={pending}
                            className="shrink-0 rounded-full p-2 text-subtle transition hover:bg-danger/10 hover:text-danger disabled:opacity-40"
                            aria-label={`Borrar a ${u.full_name || u.email}`}
                            title="Borrar usuario"
                          >
                            {deleting === u.id ? <Loader2 className="size-4 animate-spin" /> : <Trash2 className="size-4" />}
                          </button>
                        )}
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
