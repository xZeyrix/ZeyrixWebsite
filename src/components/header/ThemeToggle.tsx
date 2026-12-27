"use client";

import { useRef } from "react";
import { useTranslations } from "next-intl";
import MoonIcon from "@/src/icons/moon.svg";
import SunIcon from "@/src/icons/sun.svg";
import { useTheme } from "@/src/hooks/useTheme";
import { setTheme } from "@/src/lib/theme";

/**
 * Both icons are always in the DOM and the `light:` variant decides which one shows, so the
 * markup is the same on the server and the client and the right icon is there from the first paint.
 */

/** Desktop: a square button; the page changes with a wave that spreads from it. */
export function ThemeButton() {
  const t = useTranslations("menu");
  const theme = useTheme();
  const ref = useRef<HTMLButtonElement>(null);

  function toggle() {
    const rect = ref.current?.getBoundingClientRect();
    setTheme(theme === "light" ? "dark" : "light", {
      origin: rect ? { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 } : undefined,
    });
  }

  return (
    <button
      ref={ref}
      type="button"
      onClick={toggle}
      aria-label={theme === "light" ? t("switchToDark") : t("switchToLight")}
      className="relative flex size-10 items-center justify-center rounded-lg border border-border bg-surface text-foreground transition-colors hover:border-foreground-muted hover:cursor-pointer"
    >
      <MoonIcon className="absolute size-5 rotate-0 scale-100 opacity-100 transition duration-300 light:-rotate-90 light:scale-50 light:opacity-0" />
      <SunIcon className="absolute size-5 rotate-90 scale-50 opacity-0 transition duration-300 light:rotate-0 light:scale-100 light:opacity-100" />
    </button>
  );
}

/** Mobile menu: a wide switch, moon on the left, sun on the right; the page changes with a short cross-fade. */
export function ThemeSwitch() {
  const t = useTranslations("menu");
  const theme = useTheme();

  return (
    <button
      type="button"
      role="switch"
      aria-checked={theme === "light"}
      aria-label={t("lightTheme")}
      onClick={() => setTheme(theme === "light" ? "dark" : "light")}
      className="flex h-14 w-full items-center gap-4 rounded-lg border border-border bg-surface px-4 hover:cursor-pointer"
    >
      <MoonIcon className="size-5 shrink-0 text-foreground transition-colors duration-300 light:text-foreground-muted" />
      <span className="relative h-px flex-1 bg-border" aria-hidden>
        <span className="absolute left-0 top-1/2 size-2 -translate-y-1/2 rounded-full bg-foreground transition-[left,translate] duration-300 ease-out light:left-full light:-translate-x-full" />
      </span>
      <SunIcon className="size-5 shrink-0 text-foreground-muted transition-colors duration-300 light:text-foreground" />
    </button>
  );
}
