"use client";

import { useEffect, useState } from "react";
import { Monitor, Moon, Sun } from "lucide-react";
import { THEME_COOKIE, parseTheme, type ThemePref } from "@/lib/theme";
import { cn } from "@/lib/cn";

const OPTIONS: { value: ThemePref; label: string; icon: typeof Moon }[] = [
  { value: "dark", label: "Oscuro", icon: Moon },
  { value: "light", label: "Claro", icon: Sun },
  { value: "system", label: "Automático", icon: Monitor },
];

function save(pref: ThemePref) {
  document.cookie = `${THEME_COOKIE}=${pref}; path=/; max-age=31536000; samesite=lax`;
}

function apply(pref: ThemePref) {
  const theme = pref === "system" ? (matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark") : pref;
  document.documentElement.dataset.theme = theme;
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", theme === "light" ? "#f4f6fb" : "#080b1a");
}

/** Selector de tema. Se guarda en una cookie por 1 año (sólo en este dispositivo). */
export function ThemeSwitcher() {
  const [pref, setPref] = useState<ThemePref>("dark");

  useEffect(() => {
    const match = document.cookie.match(new RegExp(`(?:^|; )${THEME_COOKIE}=([^;]+)`));
    // eslint-disable-next-line react-hooks/set-state-in-effect -- lee la preferencia guardada al montar
    setPref(parseTheme(match?.[1]));
  }, []);

  useEffect(() => {
    if (pref !== "system") return;
    const mq = matchMedia("(prefers-color-scheme: light)");
    const onChange = () => apply("system");
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, [pref]);

  function choose(next: ThemePref) {
    setPref(next);
    save(next);
    apply(next);
  }

  return (
    <div>
      <h2 className="font-semibold">Apariencia</h2>
      <div className="mt-3 grid grid-cols-3 gap-1 rounded-2xl bg-ink-850 p-1 ring-1 ring-inset ring-line" role="radiogroup" aria-label="Tema">
        {OPTIONS.map(({ value, label, icon: Icon }) => (
          <button
            key={value}
            type="button"
            role="radio"
            aria-checked={pref === value}
            onClick={() => choose(value)}
            className={cn(
              "flex h-10 items-center justify-center gap-1.5 rounded-xl text-[13px] font-medium transition",
              pref === value ? "bg-brand-500 text-white" : "text-muted hover:text-fg",
            )}
          >
            <Icon className="size-4" aria-hidden /> {label}
          </button>
        ))}
      </div>
    </div>
  );
}
