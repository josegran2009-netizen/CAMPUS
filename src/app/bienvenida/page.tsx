import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getProfile, requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { OnboardingWizard } from "@/components/onboarding/wizard";
import { Logo } from "@/components/ui/logo";
import type { School } from "@/lib/types";

export const metadata: Metadata = { title: "Configura tu cuenta" };

export default async function Page() {
  await requireUser();
  const profile = await getProfile();
  if (profile?.onboarding_completed_at) redirect("/inicio");

  const supabase = await createClient();
  const { data: schools, error } = await supabase.from("schools").select("id, name, short_name").order("name");

  return (
    <main className="pt-safe pb-safe mx-auto flex min-h-dvh w-full max-w-lg flex-col px-5 py-8">
      <Logo className="mb-8" />
      <OnboardingWizard
        firstName={(profile?.full_name ?? "").split(" ")[0] ?? ""}
        schools={(schools ?? []) as School[]}
        loadError={error ? "No se pudo cargar la lista de escuelas. Recarga la página." : null}
      />
    </main>
  );
}
