import { Logo } from "@/components/ui/logo";
import { ClearOfflineSnapshot } from "@/components/pwa/offline-snapshot";

export default function AuthLayout({ children }: LayoutProps<"/">) {
  return (
    <main className="pt-safe pb-safe flex min-h-dvh flex-col items-center justify-center px-5 py-10">
      {/* Sin sesión: se borra la copia del horario guardada en este teléfono. */}
      <ClearOfflineSnapshot />
      <div className="w-full max-w-[400px] animate-fade-up">
        <div className="mb-8 flex justify-center">
          <Logo />
        </div>
        {children}
      </div>
    </main>
  );
}
