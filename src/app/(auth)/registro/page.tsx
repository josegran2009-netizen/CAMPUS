import type { Metadata } from "next";
import { SignUpForm } from "@/components/auth/auth-forms";

export const metadata: Metadata = { title: "Crear cuenta" };

export default function Page() {
  return <SignUpForm />;
}
