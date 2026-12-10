import { redirect } from "next/navigation";
import { getProfile, getSessionUser } from "@/lib/auth";

export default async function Root() {
  const user = await getSessionUser();
  if (!user) redirect("/entrar");
  const profile = await getProfile();
  redirect(profile?.onboarding_completed_at ? "/inicio" : "/bienvenida");
}
