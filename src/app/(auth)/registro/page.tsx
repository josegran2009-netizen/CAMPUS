import type { Metadata } from "next";
import Link from "next/link";
import { SignUpForm } from "@/components/auth/auth-forms";
import { getSessionUser } from "@/lib/auth";
import { Card } from "@/components/ui/card";
import { Button, buttonClasses } from "@/components/ui/button";

export const metadata: Metadata = { title: "Crear cuenta" };

export default async function Page() {
  const user = await getSessionUser();
  if (user) {
    // Con una sesión abierta no se puede registrar otra cuenta en el mismo navegador.
    return (
      <Card className="p-6 text-center">
        <h1 className="text-xl font-semibold">Ya tienes una sesión abierta</h1>
        <p className="mt-2 text-sm text-muted">
          Entraste como <span className="text-fg">{user.email}</span>. Para crear otra cuenta, primero cierra sesión.
        </p>
        <div className="mt-6 flex flex-col gap-2">
          <form action="/auth/salir" method="post">
            <input type="hidden" name="next" value="/registro" />
            <Button type="submit" className="w-full">Cerrar sesión y crear otra cuenta</Button>
          </form>
          <Link href="/inicio" className={buttonClasses("ghost", "md", "w-full")}>Volver a mi cuenta</Link>
        </div>
      </Card>
    );
  }
  return <SignUpForm />;
}
