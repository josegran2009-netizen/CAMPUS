import type { Metadata } from "next";
import { ResetPasswordForm } from "@/components/auth/auth-forms";
import { requireUser } from "@/lib/auth";

export const metadata: Metadata = { title: "Nueva contraseña" };

export default async function Page() {
  // Llega aquí con la sesión temporal creada por el enlace de recuperación.
  await requireUser();
  return <ResetPasswordForm />;
}
