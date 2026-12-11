"use client";

import { useActionState, useEffect, useMemo, useState } from "react";
import { ArrowLeft, Building2, CalendarCheck2, Check, Copy, GraduationCap, Loader2, PenLine, Users } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { completeOnboarding } from "@/app/bienvenida/actions";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Field, Select } from "@/components/ui/field";
import { SubmitButton } from "@/components/ui/submit-button";
import { Alert } from "@/components/ui/alert";
import { cn } from "@/lib/cn";
import { naturalCompare } from "@/lib/sort";
import { SHIFTS, type ActionState, type Campus, type Group, type School, type Semester, type Shift } from "@/lib/types";

type Mode = "official" | "clone" | "scratch";
const STEPS = ["Bachillerato", "Semestre", "Grupo", "Horario"] as const;

export function OnboardingWizard({ firstName, schools, loadError }: { firstName: string; schools: School[]; loadError: string | null }) {
  const supabase = useMemo(() => createClient(), []);
  const [step, setStep] = useState(0);
  const [noSchool, setNoSchool] = useState(schools.length === 0);

  // Con una sola escuela (Universidad de Colima) se selecciona sola.
  const singleSchool = schools.length === 1 ? schools[0] : null;
  const [schoolId, setSchoolId] = useState(singleSchool?.id ?? "");
  const [campusId, setCampusId] = useState("");
  const [semesterId, setSemesterId] = useState("");
  const [groupId, setGroupId] = useState("");
  const [shift, setShift] = useState<Shift | "">("");
  const [mode, setMode] = useState<Mode | "">("");

  const [campuses, setCampuses] = useState<Campus[]>([]);
  const [semesters, setSemesters] = useState<Semester[]>([]);
  const [groups, setGroups] = useState<Group[]>([]);
  const [hasOfficial, setHasOfficial] = useState<boolean | null>(null);
  const [loading, setLoading] = useState<string | null>(null);
  const [fetchError, setFetchError] = useState<string | null>(null);

  const [state, action] = useActionState(completeOnboarding, {} as ActionState);

  // Carga en cascada del catálogo real (RLS: lectura para usuarios autenticados).
  useEffect(() => {
    if (!schoolId) return;
    let cancelled = false;
    (async () => {
      setLoading("campuses");
      const { data, error } = await supabase.from("campuses").select("id, school_id, name, city, state").eq("school_id", schoolId).order("name");
      if (cancelled) return;
      setLoading(null);
      if (error) setFetchError("No se pudieron cargar los planteles.");
      else setCampuses([...(data as Campus[])].sort((a, b) => naturalCompare(a.name, b.name)));
    })();
    return () => {
      cancelled = true;
    };
  }, [schoolId, supabase]);

  useEffect(() => {
    if (!campusId) return;
    let cancelled = false;
    (async () => {
      setLoading("semesters");
      const { data, error } = await supabase.from("semesters").select("id, campus_id, number, name").eq("campus_id", campusId).order("number");
      if (cancelled) return;
      setLoading(null);
      if (error) setFetchError("No se pudieron cargar los semestres.");
      else setSemesters(data as Semester[]);
    })();
    return () => {
      cancelled = true;
    };
  }, [campusId, supabase]);

  useEffect(() => {
    if (!semesterId) return;
    let cancelled = false;
    (async () => {
      setLoading("groups");
      const { data, error } = await supabase.from("groups").select("id, semester_id, name, shift").eq("semester_id", semesterId);
      if (cancelled) return;
      setLoading(null);
      if (error) setFetchError("No se pudieron cargar los grupos.");
      else setGroups([...(data as Group[])].sort((a, b) => naturalCompare(a.name, b.name)));
    })();
    return () => {
      cancelled = true;
    };
  }, [semesterId, supabase]);

  useEffect(() => {
    if (!groupId) return;
    let cancelled = false;
    (async () => {
      const { data, error } = await supabase.from("schedules").select("id").eq("group_id", groupId).maybeSingle();
      if (cancelled) return;
      if (error) setFetchError("No se pudo verificar el horario de tu grupo.");
      setHasOfficial(Boolean(data));
    })();
    return () => {
      cancelled = true;
    };
  }, [groupId, supabase]);

  const selectedGroup = groups.find((g) => g.id === groupId);
  const canNext = [
    noSchool || Boolean(schoolId && campusId),
    noSchool || Boolean(semesterId),
    Boolean(shift) && (noSchool || Boolean(groupId)),
    Boolean(mode),
  ][step];

  function skipSchool() {
    setNoSchool(true);
    setSchoolId(singleSchool?.id ?? "");
    setCampusId("");
    setSemesterId("");
    setGroupId("");
    setMode("scratch");
    setStep(2);
  }

  return (
    <div className="flex flex-1 flex-col">
      <div className="mb-6 animate-fade-up">
        <p className="text-sm text-muted">Hola{firstName ? `, ${firstName}` : ""} 👋</p>
        <h1 className="mt-1 text-[26px] font-semibold leading-tight tracking-tight">Configuremos tu CAMPUS</h1>
      </div>

      <ol className="mb-6 grid grid-cols-4 gap-2" aria-label="Progreso">
        {STEPS.map((s, i) => (
          <li key={s} className="flex flex-col gap-1.5">
            <span className={cn("h-1 rounded-full transition-colors duration-300", i <= step ? "bg-brand-500" : "bg-ink-700")} />
            <span className={cn("text-[11px] font-medium", i === step ? "text-fg" : "text-subtle")} aria-current={i === step ? "step" : undefined}>
              {s}
            </span>
          </li>
        ))}
      </ol>

      {(loadError || fetchError) && <Alert className="mb-4">{loadError ?? fetchError}</Alert>}

      <form action={action} className="flex flex-1 flex-col">
        <input type="hidden" name="group_id" value={noSchool ? "" : groupId} />
        <input type="hidden" name="shift" value={shift} />
        <input type="hidden" name="mode" value={mode} />

        <Card key={step} className="animate-fade-up p-5">
          {step === 0 && (
            <StepHeader icon={Building2} title="¿En qué bachillerato estudias?" subtitle={singleSchool ? singleSchool.name : "Elige tu escuela y tu bachillerato."}>
              {schools.length === 0 ? (
                <p className="text-sm text-muted">
                  Todavía no hay bachilleratos registrados en CAMPUS. Puedes continuar con un horario personal y unirte a tu grupo después.
                </p>
              ) : (
                <div className="flex flex-col gap-4">
                  {!singleSchool && (
                  <Field label="Escuela" htmlFor="school">
                    <Select
                      id="school"
                      value={schoolId}
                      onChange={(e) => {
                        setNoSchool(false);
                        setSchoolId(e.target.value);
                        setCampusId("");
                        setCampuses([]);
                        setSemesterId("");
                        setGroupId("");
                      }}
                    >
                      <option value="">Selecciona tu escuela</option>
                      {schools.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.short_name ? `${s.short_name} · ${s.name}` : s.name}
                        </option>
                      ))}
                    </Select>
                  </Field>
                  )}
                  {schoolId && (
                    <Field label="Bachillerato" htmlFor="campus">
                      <Select
                        id="campus"
                        value={campusId}
                        disabled={loading === "campuses"}
                        onChange={(e) => {
                          setNoSchool(false);
                          setCampusId(e.target.value);
                          setSemesterId("");
                          setSemesters([]);
                          setGroupId("");
                        }}
                      >
                        <option value="">{loading === "campuses" ? "Cargando…" : campuses.length ? "Selecciona tu bachillerato" : "Aún no hay bachilleratos registrados"}</option>
                        {campuses.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.name}
                            {c.city ? ` · ${c.city}` : ""}
                          </option>
                        ))}
                      </Select>
                    </Field>
                  )}
                </div>
              )}
              <button type="button" onClick={skipSchool} className="mt-4 text-[13px] text-brand-300 hover:text-brand-400">
                Mi bachillerato no aparece
              </button>
            </StepHeader>
          )}

          {step === 1 && (
            <StepHeader icon={GraduationCap} title="¿En qué semestre vas?" subtitle="Así mostramos los grupos correctos.">
              <ChoiceGrid
                loading={loading === "semesters"}
                empty="Tu bachillerato aún no tiene semestres registrados."
                items={semesters.map((s) => ({ id: s.id, label: s.name, sub: `${s.number}°` }))}
                value={semesterId}
                onChange={(id) => {
                  setSemesterId(id);
                  setGroupId("");
                  setGroups([]);
                }}
              />
              {loading !== "semesters" && semesters.length === 0 && <MissingGroup onContinue={skipSchool} />}
            </StepHeader>
          )}

          {step === 2 && (
            <StepHeader icon={Users} title={noSchool ? "¿En qué turno estudias?" : "¿Cuál es tu grupo?"} subtitle={noSchool ? "Lo usaremos en tu perfil." : "Elige tu grupo y confirma tu turno."}>
              {!noSchool && (
                <ChoiceGrid
                  loading={loading === "groups"}
                  empty="Este semestre aún no tiene grupos registrados."
                  items={groups.map((g) => ({ id: g.id, label: g.name, sub: SHIFTS.find((s) => s.value === g.shift)?.label }))}
                  value={groupId}
                  onChange={(id) => {
                    setGroupId(id);
                    setHasOfficial(null);
                    setMode("");
                    const g = groups.find((x) => x.id === id);
                    if (g) setShift(g.shift);
                  }}
                />
              )}
              {!noSchool && loading !== "groups" && groups.length === 0 && <MissingGroup onContinue={skipSchool} />}
              <Field label="Turno" htmlFor="shift-select" className="mt-4">
                <Select id="shift-select" value={shift} onChange={(e) => setShift(e.target.value as Shift)}>
                  <option value="">Selecciona tu turno</option>
                  {SHIFTS.map((s) => (
                    <option key={s.value} value={s.value}>{s.label}</option>
                  ))}
                </Select>
              </Field>
            </StepHeader>
          )}

          {step === 3 && (
            <StepHeader icon={CalendarCheck2} title="Tu horario" subtitle={selectedGroup ? `Grupo ${selectedGroup.name}` : "Horario personal"}>
              {!noSchool && hasOfficial === null ? (
                <p className="flex items-center gap-2 text-sm text-muted"><Loader2 className="size-4 animate-spin" /> Buscando el horario de tu grupo…</p>
              ) : (
                <div className="flex flex-col gap-2.5" role="radiogroup" aria-label="Cómo configurar tu horario">
                  {!noSchool && hasOfficial && (
                    <>
                      <ModeOption icon={Check} title="Usar el horario oficial" text="Se actualiza automáticamente cuando tu escuela lo modifique." selected={mode === "official"} onSelect={() => setMode("official")} />
                      <ModeOption icon={Copy} title="Importar y personalizar" text="Copiamos el horario oficial para que lo ajustes a tu medida." selected={mode === "clone"} onSelect={() => setMode("clone")} />
                    </>
                  )}
                  {!noSchool && hasOfficial === false && (
                    <p className="mb-1 text-sm text-muted">Tu grupo todavía no tiene un horario oficial cargado. Puedes crear el tuyo en un par de minutos.</p>
                  )}
                  <ModeOption icon={PenLine} title="Crear mi horario desde cero" text="Agrega tus materias, horas, profesores y salones." selected={mode === "scratch"} onSelect={() => setMode("scratch")} />
                </div>
              )}
              {state.error && <Alert className="mt-4">{state.error}</Alert>}
            </StepHeader>
          )}
        </Card>

        <div className="mt-auto flex items-center gap-3 pt-6">
          {step > 0 && (
            <Button
              variant="secondary"
              onClick={() => setStep((s) => (noSchool && s === 2 ? 0 : s - 1))}
              aria-label="Paso anterior"
              className="w-12 px-0"
            >
              <ArrowLeft className="size-5" />
            </Button>
          )}
          {step < 3 ? (
            <Button className="flex-1" disabled={!canNext} onClick={() => setStep((s) => s + 1)}>
              {step === 0 && noSchool ? "Continuar sin bachillerato" : "Continuar"}
            </Button>
          ) : (
            <SubmitButton className="flex-1" disabled={!canNext} pendingText="Guardando…">
              Ir a mi CAMPUS
            </SubmitButton>
          )}
        </div>
      </form>
    </div>
  );
}

function MissingGroup({ onContinue }: { onContinue: () => void }) {
  return (
    <div className="mt-3 rounded-2xl bg-warning/10 p-4 text-[13px] ring-1 ring-inset ring-warning/25">
      <p className="font-medium text-warning">Tu grupo todavía no está registrado</p>
      <p className="mt-1 text-muted">
        Pide a la administración de CAMPUS que lo agregue. Mientras tanto puedes continuar con un horario personal y elegir tu grupo
        después en Perfil → Escuela y grupo.
      </p>
      <Button size="sm" variant="secondary" className="mt-3" onClick={onContinue}>
        Continuar sin grupo
      </Button>
    </div>
  );
}

function StepHeader({ icon: Icon, title, subtitle, children }: { icon: typeof Building2; title: string; subtitle: string; children: React.ReactNode }) {
  return (
    <div>
      <div className="mb-5 flex items-center gap-3">
        <span className="flex size-10 items-center justify-center rounded-2xl bg-brand-500/15 text-brand-300">
          <Icon className="size-5" aria-hidden />
        </span>
        <div>
          <h2 className="font-semibold">{title}</h2>
          <p className="text-[13px] text-muted">{subtitle}</p>
        </div>
      </div>
      {children}
    </div>
  );
}

function ChoiceGrid({
  items,
  value,
  onChange,
  loading,
  empty,
}: {
  items: { id: string; label: string; sub?: string }[];
  value: string;
  onChange: (id: string) => void;
  loading: boolean;
  empty: string;
}) {
  if (loading) return <p className="flex items-center gap-2 text-sm text-muted"><Loader2 className="size-4 animate-spin" /> Cargando…</p>;
  if (items.length === 0) return <p className="text-sm text-muted">{empty}</p>;
  return (
    <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3" role="radiogroup">
      {items.map((it) => (
        <button
          key={it.id}
          type="button"
          role="radio"
          aria-checked={value === it.id}
          onClick={() => onChange(it.id)}
          className={cn(
            "flex flex-col items-start rounded-2xl px-4 py-3 text-left ring-1 ring-inset transition-all active:scale-[0.97]",
            value === it.id ? "bg-brand-500/15 ring-brand-500" : "bg-ink-850 ring-line-strong hover:bg-ink-700",
          )}
        >
          <span className="font-medium">{it.label}</span>
          {it.sub && <span className="text-[12px] text-muted">{it.sub}</span>}
        </button>
      ))}
    </div>
  );
}

function ModeOption({ icon: Icon, title, text, selected, onSelect }: { icon: typeof Check; title: string; text: string; selected: boolean; onSelect: () => void }) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={selected}
      onClick={onSelect}
      className={cn(
        "flex items-start gap-3 rounded-2xl p-4 text-left ring-1 ring-inset transition-all active:scale-[0.98]",
        selected ? "bg-brand-500/15 ring-brand-500" : "bg-ink-850 ring-line-strong hover:bg-ink-700",
      )}
    >
      <Icon className={cn("mt-0.5 size-5 shrink-0", selected ? "text-brand-300" : "text-muted")} aria-hidden />
      <span>
        <span className="block font-medium">{title}</span>
        <span className="block text-[13px] text-muted">{text}</span>
      </span>
    </button>
  );
}
