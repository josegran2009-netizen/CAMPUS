"use client";

import { useState } from "react";
import { Plus, X } from "lucide-react";
import { createCatalogItem } from "@/app/(app)/admin/actions";
import { Button } from "@/components/ui/button";
import { Field, Input, Select } from "@/components/ui/field";
import { SubmitButton } from "@/components/ui/submit-button";
import { Alert } from "@/components/ui/alert";
import { SHIFTS, type ActionState } from "@/lib/types";

type Kind = "school" | "campus" | "semester" | "group";
const LABEL: Record<Kind, string> = { school: "escuela", campus: "bachillerato", semester: "semestre", group: "grupo" };

export function CatalogForm({ kind, parentField, parentId }: { kind: Kind; parentField?: string; parentId?: string }) {
  const [open, setOpen] = useState(false);
  const [state, setState] = useState<ActionState>({});
  const fe = state.fieldErrors ?? {};

  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} className="inline-flex items-center gap-1.5 rounded-xl px-2 py-1.5 text-[13px] font-medium text-brand-300 hover:bg-white/5">
        <Plus className="size-3.5" /> Agregar {LABEL[kind]}
      </button>
    );
  }

  async function submit(fd: FormData) {
    const res = await createCatalogItem(kind, fd);
    setState(res);
    if (res.ok) setOpen(false);
  }

  const id = (f: string) => `${kind}-${parentId ?? "root"}-${f}`;
  return (
    <form action={submit} className="my-2 flex flex-col gap-3 rounded-2xl bg-ink-850 p-3 ring-1 ring-inset ring-line animate-fade-in">
      {state.error && <Alert>{state.error}</Alert>}
      {parentField && <input type="hidden" name={parentField} value={parentId} />}
      {kind === "semester" ? (
        <div className="grid grid-cols-[90px_1fr] gap-3">
          <Field label="Número" htmlFor={id("number")} error={fe.number}>
            <Input id={id("number")} name="number" type="number" min={1} max={12} required />
          </Field>
          <Field label="Nombre" htmlFor={id("name")} error={fe.name}>
            <Input id={id("name")} name="name" required maxLength={60} placeholder="Primer semestre" />
          </Field>
        </div>
      ) : (
        <Field label="Nombre" htmlFor={id("name")} error={fe.name}>
          <Input id={id("name")} name="name" required maxLength={kind === "group" ? 20 : 120} placeholder={kind === "group" ? "Ej. A o 101" : kind === "campus" ? "Ej. Bachillerato 4" : undefined} />
        </Field>
      )}
      {kind === "school" && (
        <Field label="Siglas (opcional)" htmlFor={id("short")} error={fe.short_name}>
          <Input id={id("short")} name="short_name" maxLength={20} />
        </Field>
      )}
      {kind === "campus" && (
        <div className="grid grid-cols-2 gap-3">
          <Field label="Ciudad" htmlFor={id("city")}><Input id={id("city")} name="city" maxLength={80} /></Field>
          <Field label="Estado" htmlFor={id("state")}><Input id={id("state")} name="state" maxLength={80} /></Field>
        </div>
      )}
      {kind === "group" && (
        <Field label="Turno" htmlFor={id("shift")}>
          <Select id={id("shift")} name="shift" defaultValue="matutino">
            {SHIFTS.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
          </Select>
        </Field>
      )}
      <div className="flex gap-2">
        <Button variant="ghost" size="sm" onClick={() => setOpen(false)} aria-label="Cancelar"><X className="size-4" /></Button>
        <SubmitButton size="sm" className="flex-1" pendingText="Guardando…">Guardar {LABEL[kind]}</SubmitButton>
      </div>
    </form>
  );
}
