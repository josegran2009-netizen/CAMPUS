"use client";

import { useActionState } from "react";
import { updateProfile } from "@/app/(app)/perfil/actions";
import { Field, Input, Select } from "@/components/ui/field";
import { SubmitButton } from "@/components/ui/submit-button";
import { Alert } from "@/components/ui/alert";
import { SHIFTS, type ActionState, type Profile } from "@/lib/types";

function Toggle({ name, defaultChecked, title, text }: { name: string; defaultChecked: boolean; title: string; text: string }) {
  return (
    <label className="flex cursor-pointer items-start justify-between gap-4 py-3">
      <span>
        <span className="block text-sm font-medium">{title}</span>
        <span className="block text-[12px] text-muted">{text}</span>
      </span>
      <input type="checkbox" name={name} defaultChecked={defaultChecked} className="peer sr-only" />
      <span
        aria-hidden
        className="relative mt-0.5 h-7 w-12 shrink-0 rounded-full bg-ink-600 transition-colors after:absolute after:left-0.5 after:top-0.5 after:size-6 after:rounded-full after:bg-white after:shadow after:transition-transform peer-checked:bg-brand-500 peer-checked:after:translate-x-5 peer-focus-visible:ring-2 peer-focus-visible:ring-brand-400"
      />
    </label>
  );
}

export function ProfileForm({ profile, email }: { profile: Profile; email: string | null }) {
  const [state, action] = useActionState(updateProfile, {} as ActionState);
  const fe = state.fieldErrors ?? {};
  return (
    <form action={action} className="flex flex-col gap-4">
      {state.error && <Alert>{state.error}</Alert>}
      {state.ok && <Alert tone="success">{state.message}</Alert>}
      <Field label="Nombre completo" htmlFor="full_name" error={fe.full_name}>
        <Input id="full_name" name="full_name" required maxLength={80} defaultValue={profile.full_name} autoComplete="name" />
      </Field>
      <Field label="Correo electrónico" htmlFor="email" hint="Sólo tú puedes verlo.">
        <Input id="email" value={email ?? ""} disabled readOnly />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Turno" htmlFor="shift">
          <Select id="shift" name="shift" defaultValue={profile.shift ?? ""}>
            <option value="">Sin especificar</option>
            {SHIFTS.map((s) => (
              <option key={s.value} value={s.value}>{s.label}</option>
            ))}
          </Select>
        </Field>
        <Field label="Cumpleaños (opcional)" htmlFor="birthday" error={fe.birthday}>
          <Input id="birthday" name="birthday" type="date" defaultValue={profile.birthday ?? ""} />
        </Field>
      </div>

      <div className="mt-2">
        <h3 className="px-1 text-[13px] font-semibold uppercase tracking-wider text-subtle">Privacidad</h3>
        <div className="mt-1 divide-y divide-line px-1">
          <Field label="¿Quién puede ver tu horario?" htmlFor="schedule_visibility" className="py-3">
            <Select id="schedule_visibility" name="schedule_visibility" defaultValue={profile.schedule_visibility}>
              <option value="private">Sólo yo</option>
              <option value="friends">Mis amigos</option>
            </Select>
          </Field>
          <Toggle name="discoverable" defaultChecked={profile.discoverable} title="Aparecer en búsquedas" text="Otros estudiantes podrán encontrarte por tu nombre y enviarte solicitudes." />
          <Toggle name="show_birthday" defaultChecked={profile.show_birthday} title="Mostrar mi cumpleaños a amigos" text="Sólo el día y el mes, nunca el año." />
        </div>
      </div>

      <SubmitButton pendingText="Guardando…" className="mt-2">Guardar cambios</SubmitButton>
    </form>
  );
}
