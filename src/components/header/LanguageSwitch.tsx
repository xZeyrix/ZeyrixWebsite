"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useLocale } from "next-intl";
import { routing } from "@/src/i18n/routing";
import { switchLocalePath } from "@/src/lib/localePath";

const LABELS: Record<string, string> = { en: "EN", ru: "RU", kk: "KZ" };

/** The same page in each language of the site. */
export function LanguageSwitch({ className = "" }: { className?: string }) {
  const locale = useLocale();
  const pathname = usePathname();

  return (
    <div className={`flex items-center gap-1 ${className}`} role="group" aria-label="Language">
      {routing.locales.map((code) => (
        <Link
          key={code}
          href={switchLocalePath(pathname, code)}
          hrefLang={code}
          aria-current={code === locale ? "true" : undefined}
          className={`rounded-md px-2.5 py-1.5 text-label transition ${
            code === locale
              ? "bg-elevated text-foreground"
              : "text-foreground-muted hover:text-foreground"
          }`}
        >
          {LABELS[code] ?? code.toUpperCase()}
        </Link>
      ))}
    </div>
  );
}
