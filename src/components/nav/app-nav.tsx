"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { CalendarClock, Home, MessageCircle, Shield, UserRound, Users, type LucideIcon } from "lucide-react";
import { Logo } from "@/components/ui/logo";
import { Avatar } from "@/components/ui/avatar";
import { cn } from "@/lib/cn";

interface NavItem {
  href: string;
  label: string;
  icon: LucideIcon;
}

const BASE: NavItem[] = [
  { href: "/inicio", label: "Inicio", icon: Home },
  { href: "/horario", label: "Horario", icon: CalendarClock },
  { href: "/amigos", label: "Amigos", icon: Users },
  { href: "/mensajes", label: "Mensajes", icon: MessageCircle },
  { href: "/perfil", label: "Perfil", icon: UserRound },
];
const ADMIN: NavItem = { href: "/admin", label: "Administración", icon: Shield };

export function AppNav({
  isAdmin,
  name,
  avatarUrl,
  groupLabel,
  badges = {},
}: {
  isAdmin: boolean;
  name: string;
  avatarUrl: string | null;
  groupLabel: string | null;
  badges?: Record<string, number>;
}) {
  const pathname = usePathname();
  const items = isAdmin ? [...BASE, ADMIN] : BASE;
  const isActive = (href: string) => pathname === href || pathname.startsWith(`${href}/`);

  return (
    <>
      {/* Escritorio: barra lateral */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col border-r border-line bg-ink-900/80 px-4 py-6 backdrop-blur-xl lg:flex">
        <Link href="/inicio" className="px-2">
          <Logo />
        </Link>
        <nav className="mt-10 flex flex-col gap-1" aria-label="Principal">
          {items.map(({ href, label, icon: Icon }) => (
            <Link
              key={href}
              href={href}
              aria-current={isActive(href) ? "page" : undefined}
              className={cn(
                "group flex h-11 items-center gap-3 rounded-xl px-3 text-[15px] font-medium transition-colors",
                isActive(href) ? "bg-brand-500/15 text-fg" : "text-muted hover:bg-white/5 hover:text-fg",
              )}
            >
              <Icon className={cn("size-[18px]", isActive(href) ? "text-brand-300" : "")} aria-hidden />
              <span className="flex-1">{label}</span>
              {badges[href] ? <Badge n={badges[href]} /> : null}
            </Link>
          ))}
        </nav>
        <Link href="/perfil" className="mt-auto flex items-center gap-3 rounded-2xl p-2 hover:bg-white/5">
          <Avatar name={name} src={avatarUrl} size={36} />
          <span className="min-w-0">
            <span className="block truncate text-sm font-medium">{name || "Mi perfil"}</span>
            {groupLabel && <span className="block truncate text-[12px] text-muted">{groupLabel}</span>}
          </span>
        </Link>
      </aside>

      {/* Móvil: barra inferior estilo iOS */}
      <nav
        className="pb-safe fixed inset-x-0 bottom-0 z-30 border-t border-line bg-ink-900/85 backdrop-blur-2xl lg:hidden"
        aria-label="Principal"
      >
        <ul className="mx-auto flex h-16 max-w-md items-stretch justify-around px-2">
          {items.map(({ href, label, icon: Icon }) => {
            const active = isActive(href);
            return (
              <li key={href} className="flex-1">
                <Link
                  href={href}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "flex h-full flex-col items-center justify-center gap-1 text-[11px] font-medium transition-colors active:scale-95",
                    active ? "text-fg" : "text-subtle",
                  )}
                >
                  <span className={cn("relative flex h-7 w-12 items-center justify-center rounded-full transition-colors", active && "bg-brand-500/20")}>
                    <Icon className={cn("size-[20px]", active && "text-brand-300")} aria-hidden />
                    {badges[href] ? <Badge n={badges[href]} className="absolute -right-0.5 -top-1" /> : null}
                  </span>
                  {label === "Administración" ? "Admin" : label}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
    </>
  );
}

function Badge({ n, className }: { n: number; className?: string }) {
  return (
    <span className={cn("min-w-[18px] rounded-full bg-brand-500 px-1.5 text-center text-[11px] font-semibold leading-[18px] text-white", className)} aria-label={`${n} pendientes`}>
      {n > 9 ? "9+" : n}
    </span>
  );
}
