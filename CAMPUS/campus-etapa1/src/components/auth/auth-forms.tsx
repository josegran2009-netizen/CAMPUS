"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { Eye, EyeOff, MailCheck } from "lucide-react";
import { signIn, signUp, requestPasswordReset, updatePassword } from "@/app/(auth)/actions";
import { Card } from "@/components/ui/card";
import { Field, Input } from "@/components/ui/field";
import { SubmitButton } from "@/components/ui/submit-button";
import { Alert } from "@/components/ui/alert";
import type { ActionState } from "@/lib/types";

const initial: ActionState = {};

function PasswordInput({ id, name, autoComplete, invalid }: { id: string; name: string; autoComplete: string; invalid?: boolean }) {
  const [show, setShow] = useState(false);
  return (
    <div className="relative">
      <Input
        id={id}
        name={name}
        type={show ? "text" : "password"}
        autoComplete={autoComplete}
        required
        aria-invalid={invalid}
        aria-describedby={invalid ? `${id}-error` : undefined}
        className="pr-12"
      />
      <button
        type="button"
        onClick={() => setShow((s) => !s)}
        className="absolute inset-y-0 right-0 flex w-12 items-center justify-center text-muted hover:text-fg"
        aria-label={show ? "Ocultar contraseña" : "Mostrar contraseña"}
      >
        {show ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
      </button>
    </div>
  );
}

function Heading({ title, subtitle }: { title: string; subtitle: string }) {
  return (
    <div className="mb-6 text-center">
      <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
      <p className="mt-1.5 text-sm text-muted">{subtitle}</p>
    </div>
  );
}

export function SignInForm({ next, notice }: { next?: string; notice?: string }) {
  const [state, action] = useActionState(signIn, initial);
  const fe = state.fieldErrors ?? {};
  return (
    <>
      <Heading title="Bienvenido de vuelta" subtitle="Inicia sesión para ver tu horario de hoy" />
      <Card className="p-6">
        <form action={action} className="flex flex-col gap-4" noValidate>
          {notice && <Alert tone="success">{notice}</Alert>}
          {state.error && <Alert>{state.error}</Alert>}
          <input type="hidden" name="next" value={next ?? ""} />
          <Field label="Correo electrónico" htmlFor="email" error={fe.email}>
            <Input id="email" name="email" type="email" autoComplete="email" inputMode="email" required aria-invalid={!!fe.email} />
          </Field>
          <Field label="Contraseña" htmlFor="password" error={fe.password}>
            <PasswordInput id="password" name="password" autoComplete="current-password" invalid={!!fe.password} />
          </Field>
          <div className="-mt-1 text-right">
            <Link href="/recuperar" className="text-[13px] text-brand-300 hover:text-brand-400">
              ¿Olvidaste tu contraseña?
            </Link>
          </div>
          <SubmitButton pendingText="Entrando…" className="w-full">Iniciar sesión</SubmitButton>
        </form>
      </Card>
      <p className="mt-6 text-center text-sm text-muted">
        ¿Aún no tienes cuenta?{" "}
        <Link href="/registro" className="font-medium text-brand-300 hover:text-brand-400">Crear cuenta</Link>
      </p>
    </>
  );
}

export function SignUpForm() {
  const [state, action] = useActionState(signUp, initial);
  const fe = state.fieldErrors ?? {};
  if (state.ok) {
    return (
      <Card className="p-8 text-center animate-fade-up">
        <MailCheck className="mx-auto size-10 text-cyan-glow" aria-hidden />
        <h1 className="mt-4 text-xl font-semibold">Revisa tu correo</h1>
        <p className="mt-2 text-sm text-muted">{state.message}</p>
        <Link href="/entrar" className="mt-6 inline-block text-sm font-medium text-brand-300">Volver a iniciar sesión</Link>
      </Card>
    );
  }
  return (
    <>
      <Heading title="Crea tu cuenta" subtitle="Tu horario y tu escuela, siempre contigo" />
      <Card className="p-6">
        <form action={action} className="flex flex-col gap-4" noValidate>
          {state.error && <Alert>{state.error}</Alert>}
          <Field label="Nombre completo" htmlFor="full_name" error={fe.full_name}>
            <Input id="full_name" name="full_name" autoComplete="name" required maxLength={80} aria-invalid={!!fe.full_name} />
          </Field>
          <Field label="Correo electrónico" htmlFor="email" error={fe.email}>
            <Input id="email" name="email" type="email" autoComplete="email" inputMode="email" required aria-invalid={!!fe.email} />
          </Field>
          <Field label="Contraseña" htmlFor="password" error={fe.password} hint="Mínimo 8 caracteres, con letras y números">
            <PasswordInput id="password" name="password" autoComplete="new-password" invalid={!!fe.password} />
          </Field>
          <Field label="Confirmar contraseña" htmlFor="confirm" error={fe.confirm}>
            <PasswordInput id="confirm" name="confirm" autoComplete="new-password" invalid={!!fe.confirm} />
          </Field>
          <SubmitButton pendingText="Creando cuenta…" className="mt-1 w-full">Crear cuenta</SubmitButton>
        </form>
      </Card>
      <p className="mt-6 text-center text-sm text-muted">
        ¿Ya tienes cuenta?{" "}
        <Link href="/entrar" className="font-medium text-brand-300 hover:text-brand-400">Inicia sesión</Link>
      </p>
    </>
  );
}

export function ForgotPasswordForm() {
  const [state, action] = useActionState(requestPasswordReset, initial);
  const fe = state.fieldErrors ?? {};
  return (
    <>
      <Heading title="Recupera tu contraseña" subtitle="Te enviaremos un enlace para crear una nueva" />
      <Card className="p-6">
        {state.ok ? (
          <Alert tone="success">{state.message}</Alert>
        ) : (
          <form action={action} className="flex flex-col gap-4" noValidate>
            {state.error && <Alert>{state.error}</Alert>}
            <Field label="Correo electrónico" htmlFor="email" error={fe.email}>
              <Input id="email" name="email" type="email" autoComplete="email" inputMode="email" required aria-invalid={!!fe.email} />
            </Field>
            <SubmitButton pendingText="Enviando…" className="w-full">Enviar enlace</SubmitButton>
          </form>
        )}
      </Card>
      <p className="mt-6 text-center text-sm text-muted">
        <Link href="/entrar" className="font-medium text-brand-300 hover:text-brand-400">Volver a iniciar sesión</Link>
      </p>
    </>
  );
}

export function ResetPasswordForm() {
  const [state, action] = useActionState(updatePassword, initial);
  const fe = state.fieldErrors ?? {};
  return (
    <>
      <Heading title="Nueva contraseña" subtitle="Elige una contraseña segura para tu cuenta" />
      <Card className="p-6">
        <form action={action} className="flex flex-col gap-4" noValidate>
          {state.error && <Alert>{state.error}</Alert>}
          <Field label="Nueva contraseña" htmlFor="password" error={fe.password} hint="Mínimo 8 caracteres, con letras y números">
            <PasswordInput id="password" name="password" autoComplete="new-password" invalid={!!fe.password} />
          </Field>
          <Field label="Confirmar contraseña" htmlFor="confirm" error={fe.confirm}>
            <PasswordInput id="confirm" name="confirm" autoComplete="new-password" invalid={!!fe.confirm} />
          </Field>
          <SubmitButton pendingText="Guardando…" className="w-full">Guardar contraseña</SubmitButton>
        </form>
      </Card>
    </>
  );
}
