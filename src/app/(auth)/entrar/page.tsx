import type { Metadata } from "next";
import { SignInForm } from "@/components/auth/auth-forms";
import { safeNext } from "@/lib/validation";

export const metadata: Metadata = { title: "Iniciar sesión" };

const NOTICES: Record<string, string> = {
  sesion_cerrada: "Cerraste sesión correctamente.",
};
const ERRORS: Record<string, string> = {
  enlace_invalido: "El enlace expiró o ya se usó. Solicita uno nuevo.",
};

export default async function Page({ searchParams }: PageProps<"/entrar">) {
  const sp = await searchParams;
  const next = typeof sp.next === "string" ? safeNext(sp.next, "") : "";
  const aviso = typeof sp.aviso === "string" ? NOTICES[sp.aviso] : undefined;
  const error = typeof sp.error === "string" ? ERRORS[sp.error] : undefined;
  return (
    <>
      {error && <p role="alert" className="mb-4 rounded-2xl bg-danger/10 px-4 py-3 text-center text-sm text-danger">{error}</p>}
      <SignInForm next={next} notice={aviso} />
    </>
  );
}
