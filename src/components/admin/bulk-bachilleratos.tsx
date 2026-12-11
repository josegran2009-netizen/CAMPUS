"use client";

import { useState } from "react";
import { Layers, X } from "lucide-react";
import { createBachilleratos } from "@/app/(app)/admin/actions";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";
import { SubmitButton } from "@/components/ui/submit-button";
import { Alert } from "@/components/ui/alert";
import type { ActionState } from "@/lib/types";

/** Alta rápida de "Bachillerato 1", "Bachillerato 2"… con sus semestres. */
export function BulkBachilleratos({ schoolId }: { schoolId: string }) {
  const [open, setOpen] = useState(false);
  const [state, setState] = useState<ActionState>({});
  const fe = state.fieldErrors ?? {};
  if (!open) {
    return (
      <div className="flex flex-col gap-2">
        {state.ok && <Alert tone="success">{state.message}</Alert>}
        <button type="button" onClick={() => setOpen(true)} className="inline-flex items-center gap-1.5 rounded-xl px-2 py-1.5 text-[13px] font-medium text-brand-300 hover:bg-white/5">
          <Layers className="size-3.5" /> Crear varios bachilleratos a la vez
        </button>
      </div>
    );
  }
  async function submit(fd: FormData) {
    const res = await createBachilleratos(fd);
    setState(res);
    if (res.ok) setOpen(false);
  }
  return (
    <form action={submit} className="my-2 flex flex-col gap-3 rounded-2xl bg-ink-850 p-3 ring-1 ring-inset ring-line animate-fade-in">
      {state.error && <Alert>{state.error}</Alert>}
      <input type="hidden" name="school_id" value={schoolId} />
      <p className="text-[13px] text-muted">Se crean con el nombre “Bachillerato N”. Los que ya existan no se duplican.</p>
      <div className="grid grid-cols-3 gap-3">
        <Field label="Del" htmlFor="bulk-from" error={fe.from}>
          <Input id="bulk-from" name="from" type="number" min={1} max={200} defaultValue={1} required />
        </Field>
        <Field label="Al" htmlFor="bulk-to" error={fe.to}>
          <Input id="bulk-to" name="to" type="number" min={1} max={200} required placeholder="Ej. 30" />
        </Field>
        <Field label="Semestres" htmlFor="bulk-sem" error={fe.semesters}>
          <Input id="bulk-sem" name="semesters" type="number" min={0} max={12} defaultValue={6} required />
        </Field>
      </div>
      <div className="flex gap-2">
        <Button variant="ghost" size="sm" onClick={() => setOpen(false)} aria-label="Cancelar"><X className="size-4" /></Button>
        <SubmitButton size="sm" className="flex-1" pendingText="Creando…">Crear bachilleratos</SubmitButton>
      </div>
    </form>
  );
}
