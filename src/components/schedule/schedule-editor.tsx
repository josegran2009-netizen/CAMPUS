"use client";

import { useEffect, useState, useTransition } from "react";
import { CalendarOff, Coffee, MapPin, Pencil, Plus, Trash2, UserRound, X } from "lucide-react";
import { deleteBlock, deleteException, saveBlock, saveException } from "@/app/(app)/horario/actions";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Field, Input, Select } from "@/components/ui/field";
import { SubmitButton } from "@/components/ui/submit-button";
import { Alert } from "@/components/ui/alert";
import { cn } from "@/lib/cn";
import { WEEKDAYS_ES, formatClock, formatDuration, isoWeekday } from "@/lib/schedule/engine";
import type { ActionState, ScheduleDayRow, ScheduleExceptionRow, Subject, Teacher } from "@/lib/types";

const PALETTE = ["#7C5CFF", "#22D3EE", "#F472B6", "#34D399", "#FBBF24", "#F87171", "#60A5FA", "#A78BFA"];
const SHORT = ["Lun", "Mar", "Mié", "Jue", "Vie", "Sáb", "Dom"];
const dateFmt = new Intl.DateTimeFormat("es-MX", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });

const minutes = (a: string, b: string) => {
  const [ah, am] = a.split(":").map(Number);
  const [bh, bm] = b.split(":").map(Number);
  return bh * 60 + bm - (ah * 60 + am);
};

export function ScheduleEditor({
  scheduleId,
  editable,
  days,
  exceptions,
  subjects,
  teachers,
}: {
  scheduleId: string;
  editable: boolean;
  days: ScheduleDayRow[];
  exceptions: ScheduleExceptionRow[];
  subjects: Subject[];
  teachers: Teacher[];
}) {
  const [weekday, setWeekday] = useState(1);
  const [editing, setEditing] = useState<ScheduleDayRow | "new-class" | "new-break" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  // Día de hoy según el dispositivo (se ajusta tras montar para evitar errores de hidratación).
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- sincroniza con el reloj del dispositivo una sola vez
    setWeekday(isoWeekday(new Date()));
  }, []);

  const dayBlocks = days.filter((d) => d.weekday === weekday);
  const specialBlocks = days.filter((d) => d.specific_date);
  const scheduleExceptions = exceptions.filter((e) => e.schedule_id);
  const campusExceptions = exceptions.filter((e) => e.campus_id);

  function remove(id: string, kind: "block" | "exception") {
    setError(null);
    startTransition(async () => {
      const res = kind === "block" ? await deleteBlock(id) : await deleteException(id);
      if (res.error) setError(res.error);
    });
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="no-scrollbar -mx-4 flex gap-1.5 overflow-x-auto px-4 sm:mx-0 sm:px-0" role="tablist" aria-label="Día de la semana">
        {SHORT.map((label, i) => {
          const n = i + 1;
          const count = days.filter((d) => d.weekday === n && d.kind === "class").length;
          return (
            <button
              key={label}
              role="tab"
              aria-selected={weekday === n}
              onClick={() => {
                setWeekday(n);
                setEditing(null);
              }}
              className={cn(
                "flex min-w-[52px] flex-1 flex-col items-center rounded-2xl py-2.5 text-[13px] font-medium ring-1 ring-inset transition-all active:scale-95",
                weekday === n ? "bg-brand-500 text-white ring-brand-500" : "bg-ink-800/70 text-muted ring-line hover:text-fg",
              )}
            >
              {label}
              <span className={cn("mt-0.5 text-[11px]", weekday === n ? "text-white/80" : "text-subtle")}>{count || "–"}</span>
            </button>
          );
        })}
      </div>

      {error && <Alert>{error}</Alert>}

      <section aria-label={WEEKDAYS_ES[weekday - 1]}>
        <div className="mb-3 flex items-center justify-between px-1">
          <h2 className="text-[15px] font-semibold">{WEEKDAYS_ES[weekday - 1]}</h2>
          {editable && editing === null && (
            <div className="flex gap-2">
              <Button size="sm" variant="secondary" onClick={() => setEditing("new-break")}>
                <Coffee className="size-4" /> Receso
              </Button>
              <Button size="sm" onClick={() => setEditing("new-class")}>
                <Plus className="size-4" /> Clase
              </Button>
            </div>
          )}
        </div>

        {editing !== null && (
          <BlockForm
            key={typeof editing === "string" ? editing : editing.id}
            scheduleId={scheduleId}
            weekday={weekday}
            block={typeof editing === "string" ? null : editing}
            defaultKind={editing === "new-break" ? "break" : typeof editing === "string" ? "class" : editing.kind}
            subjects={subjects}
            teachers={teachers}
            suggestedStart={dayBlocks.at(-1)?.end_time.slice(0, 5)}
            onDone={() => setEditing(null)}
          />
        )}

        {dayBlocks.length === 0 && editing === null ? (
          <Card className="p-6 text-center text-sm text-muted">
            Sin clases registradas este día.
            {editable && " Agrega la primera con el botón “Clase”."}
          </Card>
        ) : (
          <ol className="flex flex-col gap-2">
            {dayBlocks.map((b) => (
              <BlockItem key={b.id} block={b} editable={editable} disabled={pending} onEdit={() => setEditing(b)} onDelete={() => remove(b.id, "block")} />
            ))}
          </ol>
        )}
      </section>

      {(editable || specialBlocks.length > 0 || exceptions.length > 0) && (
        <section aria-labelledby="especiales">
          <h2 id="especiales" className="mb-3 px-1 text-[15px] font-semibold">Días sin clases y horarios especiales</h2>
          <Card className="divide-y divide-line">
            {campusExceptions.map((e) => (
              <ExceptionItem key={e.id} date={e.date} title={e.note ?? "Día sin clases"} subtitle="Calendario de tu plantel" />
            ))}
            {scheduleExceptions.map((e) => (
              <ExceptionItem
                key={e.id}
                date={e.date}
                title={e.note ?? (e.kind === "no_classes" ? "Día sin clases" : "Horario especial")}
                subtitle={e.kind === "no_classes" ? "Sin clases" : "Horario especial"}
                onDelete={editable ? () => remove(e.id, "exception") : undefined}
                disabled={pending}
              />
            ))}
            {specialBlocks.map((b) => (
              <ExceptionItem
                key={b.id}
                date={b.specific_date!}
                title={`${b.kind === "break" ? (b.label ?? "Receso") : (b.subject?.name ?? b.label ?? "Clase")} · ${formatClock(b.start_time)}–${formatClock(b.end_time)}`}
                subtitle="Bloque de horario especial"
                onDelete={editable ? () => remove(b.id, "block") : undefined}
                disabled={pending}
              />
            ))}
            {exceptions.length === 0 && specialBlocks.length === 0 && <p className="p-4 text-sm text-muted">No hay días especiales registrados.</p>}
            {editable && <ExceptionForm scheduleId={scheduleId} />}
          </Card>
          {editable && (
            <p className="mt-2 px-1 text-[12px] text-subtle">
              Para un horario especial, marca el día como “Horario especial” y agrega sus bloques con la opción “Sólo en una fecha”.
            </p>
          )}
        </section>
      )}
    </div>
  );
}

function BlockItem({ block: b, editable, disabled, onEdit, onDelete }: { block: ScheduleDayRow; editable: boolean; disabled: boolean; onEdit: () => void; onDelete: () => void }) {
  const [confirming, setConfirming] = useState(false);
  const title = b.kind === "break" ? (b.label ?? "Receso") : (b.subject?.name ?? b.label ?? "Clase");
  const color = b.kind === "break" ? "#22D3EE" : (b.subject?.color ?? "#7C5CFF");
  return (
    <li className="flex items-center gap-3 rounded-2xl bg-ink-800/60 p-3.5 ring-1 ring-inset ring-line animate-fade-in">
      <span className="h-10 w-1 shrink-0 rounded-full" style={{ background: color }} aria-hidden />
      <div className="w-[68px] shrink-0 text-[13px] tabular">
        <p className="font-medium">{formatClock(b.start_time).replace(" ", " ")}</p>
        <p className="text-muted">{formatClock(b.end_time).replace(" ", " ")}</p>
      </div>
      <div className="min-w-0 flex-1">
        <p className="flex items-center gap-1.5 truncate font-medium">
          {b.kind === "break" && <Coffee className="size-3.5 text-cyan-glow" aria-hidden />}
          {title}
        </p>
        <p className="mt-0.5 flex flex-wrap gap-x-3 text-[12px] text-muted">
          <span>{formatDuration(minutes(b.start_time, b.end_time))}</span>
          {b.teacher && <span className="inline-flex items-center gap-1"><UserRound className="size-3" />{b.teacher.full_name}</span>}
          {b.room && <span className="inline-flex items-center gap-1"><MapPin className="size-3" />{b.room}</span>}
        </p>
      </div>
      {editable && (
        <div className="flex shrink-0 gap-1">
          {confirming ? (
            <>
              <Button size="sm" variant="danger" disabled={disabled} onClick={onDelete}>Eliminar</Button>
              <Button size="sm" variant="ghost" onClick={() => setConfirming(false)} aria-label="Cancelar"><X className="size-4" /></Button>
            </>
          ) : (
            <>
              <Button size="sm" variant="ghost" onClick={onEdit} aria-label={`Editar ${title}`}><Pencil className="size-4" /></Button>
              <Button size="sm" variant="ghost" onClick={() => setConfirming(true)} aria-label={`Eliminar ${title}`}><Trash2 className="size-4" /></Button>
            </>
          )}
        </div>
      )}
    </li>
  );
}

function BlockForm({
  scheduleId,
  weekday,
  block,
  defaultKind,
  subjects,
  teachers,
  suggestedStart,
  onDone,
}: {
  scheduleId: string;
  weekday: number;
  block: ScheduleDayRow | null;
  defaultKind: "class" | "break";
  subjects: Subject[];
  teachers: Teacher[];
  suggestedStart?: string;
  onDone: () => void;
}) {
  const [state, setState] = useState<ActionState>({});
  const kind = block?.kind ?? defaultKind;
  const [subjectId, setSubjectId] = useState(block?.subject_id ?? (subjects.length ? "" : "new"));
  const [teacherId, setTeacherId] = useState(block?.teacher_id ?? "");
  const [applies, setApplies] = useState<"weekday" | "date">(block?.specific_date ? "date" : "weekday");
  const [color, setColor] = useState(PALETTE[subjects.length % PALETTE.length]);
  const fe = state.fieldErrors ?? {};

  async function submit(formData: FormData) {
    const res = await saveBlock(formData);
    setState(res);
    if (res.ok) onDone();
  }

  return (
    <Card className="mb-3 p-4 animate-fade-up">
      <form action={submit} className="flex flex-col gap-4">
        <div className="flex items-center justify-between">
          <h3 className="font-semibold">{block ? "Editar bloque" : kind === "break" ? "Nuevo receso" : "Nueva clase"}</h3>
          <Button size="sm" variant="ghost" onClick={onDone} aria-label="Cerrar"><X className="size-4" /></Button>
        </div>
        {state.error && <Alert>{state.error}</Alert>}
        <input type="hidden" name="schedule_id" value={scheduleId} />
        <input type="hidden" name="kind" value={kind} />
        <input type="hidden" name="applies" value={applies} />
        {block && <input type="hidden" name="id" value={block.id} />}

        <div className="grid grid-cols-2 gap-3">
          <Field label="Inicio" htmlFor="start_time" error={fe.start_time}>
            <Input id="start_time" name="start_time" type="time" required defaultValue={block?.start_time.slice(0, 5) ?? suggestedStart ?? "07:00"} />
          </Field>
          <Field label="Fin" htmlFor="end_time" error={fe.end_time}>
            <Input id="end_time" name="end_time" type="time" required defaultValue={block?.end_time.slice(0, 5) ?? ""} />
          </Field>
        </div>

        <div className="flex flex-col gap-2">
          <div className="flex gap-2 text-[13px]" role="radiogroup" aria-label="Aplica a">
            {(["weekday", "date"] as const).map((v) => (
              <button
                key={v}
                type="button"
                role="radio"
                aria-checked={applies === v}
                onClick={() => setApplies(v)}
                className={cn("rounded-full px-3 py-1.5 ring-1 ring-inset transition", applies === v ? "bg-brand-500/20 text-fg ring-brand-500" : "text-muted ring-line-strong")}
              >
                {v === "weekday" ? "Cada semana" : "Sólo en una fecha"}
              </button>
            ))}
          </div>
          {applies === "weekday" ? (
            <Field label="Día" htmlFor="weekday" error={fe.weekday}>
              <Select id="weekday" name="weekday" defaultValue={String(block?.weekday ?? weekday)}>
                {WEEKDAYS_ES.map((d, i) => (
                  <option key={d} value={i + 1}>{d}</option>
                ))}
              </Select>
            </Field>
          ) : (
            <Field label="Fecha" htmlFor="specific_date" error={fe.specific_date ?? fe.weekday}>
              <Input id="specific_date" name="specific_date" type="date" required defaultValue={block?.specific_date ?? ""} />
            </Field>
          )}
        </div>

        {kind === "break" ? (
          <Field label="Nombre" htmlFor="label" error={fe.label}>
            <Input id="label" name="label" maxLength={60} placeholder="Receso" defaultValue={block?.label ?? ""} />
          </Field>
        ) : (
          <>
            <Field label="Materia" htmlFor="subject_id" error={fe.subject_id ?? fe.new_subject_name}>
              <Select id="subject_id" name="subject_id" value={subjectId} onChange={(e) => setSubjectId(e.target.value)}>
                <option value="" disabled>Selecciona una materia</option>
                {subjects.map((s) => (
                  <option key={s.id} value={s.id}>{s.name}</option>
                ))}
                <option value="new">＋ Nueva materia…</option>
              </Select>
            </Field>
            {subjectId === "new" && (
              <div className="flex flex-col gap-3 rounded-2xl bg-ink-850 p-3 ring-1 ring-inset ring-line">
                <Field label="Nombre de la materia" htmlFor="new_subject_name">
                  <Input id="new_subject_name" name="new_subject_name" required maxLength={80} placeholder="Ej. Química I" />
                </Field>
                <div>
                  <p className="mb-2 px-1 text-[13px] font-medium text-muted">Color</p>
                  <input type="hidden" name="new_subject_color" value={color} />
                  <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Color de la materia">
                    {PALETTE.map((c) => (
                      <button
                        key={c}
                        type="button"
                        role="radio"
                        aria-checked={color === c}
                        aria-label={`Color ${c}`}
                        onClick={() => setColor(c)}
                        className={cn("size-8 rounded-full transition-transform active:scale-90", color === c && "ring-2 ring-white ring-offset-2 ring-offset-ink-850")}
                        style={{ background: c }}
                      />
                    ))}
                  </div>
                </div>
              </div>
            )}
            <div className="grid grid-cols-2 gap-3">
              <Field label="Profesor (opcional)" htmlFor="teacher_id">
                <Select id="teacher_id" name="teacher_id" value={teacherId} onChange={(e) => setTeacherId(e.target.value)}>
                  <option value="">Sin asignar</option>
                  {teachers.map((t) => (
                    <option key={t.id} value={t.id}>{t.full_name}</option>
                  ))}
                  <option value="new">＋ Agregar…</option>
                </Select>
              </Field>
              <Field label="Salón (opcional)" htmlFor="room" error={fe.room}>
                <Input id="room" name="room" maxLength={40} placeholder="Ej. B-12" defaultValue={block?.room ?? ""} />
              </Field>
            </div>
            {teacherId === "new" && (
              <Field label="Nombre del profesor" htmlFor="new_teacher_name" error={fe.new_teacher_name}>
                <Input id="new_teacher_name" name="new_teacher_name" required maxLength={100} placeholder="Ej. Mtra. Laura Gómez" />
              </Field>
            )}
          </>
        )}

        <SubmitButton pendingText="Guardando…">{block ? "Guardar cambios" : "Agregar"}</SubmitButton>
      </form>
    </Card>
  );
}

function ExceptionItem({ date, title, subtitle, onDelete, disabled }: { date: string; title: string; subtitle: string; onDelete?: () => void; disabled?: boolean }) {
  return (
    <div className="flex items-center gap-3 p-4">
      <CalendarOff className="size-5 shrink-0 text-warning" aria-hidden />
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium">{title}</p>
        <p className="text-[12px] first-letter:uppercase text-muted">
          {dateFmt.format(new Date(`${date}T00:00:00Z`))} · {subtitle}
        </p>
      </div>
      {onDelete && (
        <Button size="sm" variant="ghost" disabled={disabled} onClick={onDelete} aria-label="Eliminar día especial">
          <Trash2 className="size-4" />
        </Button>
      )}
    </div>
  );
}

function ExceptionForm({ scheduleId }: { scheduleId: string }) {
  const [open, setOpen] = useState(false);
  const [state, setState] = useState<ActionState>({});
  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} className="flex w-full items-center gap-2 p-4 text-sm font-medium text-brand-300 hover:bg-white/[0.03]">
        <Plus className="size-4" /> Agregar día sin clases u horario especial
      </button>
    );
  }
  async function submit(fd: FormData) {
    const res = await saveException(fd);
    setState(res);
    if (res.ok) setOpen(false);
  }
  const fe = state.fieldErrors ?? {};
  return (
    <form action={submit} className="flex flex-col gap-3 p-4 animate-fade-in">
      {state.error && <Alert>{state.error}</Alert>}
      <input type="hidden" name="schedule_id" value={scheduleId} />
      <div className="grid grid-cols-2 gap-3">
        <Field label="Fecha" htmlFor="ex-date" error={fe.date}>
          <Input id="ex-date" name="date" type="date" required />
        </Field>
        <Field label="Tipo" htmlFor="ex-kind">
          <Select id="ex-kind" name="kind" defaultValue="no_classes">
            <option value="no_classes">Sin clases</option>
            <option value="special">Horario especial</option>
          </Select>
        </Field>
      </div>
      <Field label="Motivo (opcional)" htmlFor="ex-note" error={fe.note}>
        <Input id="ex-note" name="note" maxLength={120} placeholder="Ej. Consejo técnico" />
      </Field>
      <div className="flex gap-2">
        <Button variant="secondary" onClick={() => setOpen(false)}>Cancelar</Button>
        <SubmitButton className="flex-1" pendingText="Guardando…">Guardar</SubmitButton>
      </div>
    </form>
  );
}
