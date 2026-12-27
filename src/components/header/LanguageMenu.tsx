"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import GlobeIcon from "@/src/icons/globus.svg";
import CheckIcon from "@/src/icons/check.svg";
import ChevronIcon from "@/src/icons/arrowBasic.svg";
import { routing } from "@/src/i18n/routing";
import { switchLocalePath } from "@/src/lib/localePath";

/** Each language in its own language: they are never translated. A new locale only needs a line here. */
const LANGUAGE_NAMES: Record<string, string> = { en: "English", ru: "Русский", kk: "Қазақша" };

function useLanguages() {
  const locale = useLocale();
  const pathname = usePathname();

  return routing.locales.map((code) => ({
    code,
    name: LANGUAGE_NAMES[code] ?? code.toUpperCase(),
    href: switchLocalePath(pathname, code),
    current: code === locale,
  }));
}

/**
 * The same page in another language. `replace` keeps the history clean, `scroll={false}` keeps the place
 * on the page, and the navigation is a transition, so the old page stays on screen until the new one is ready.
 */
function LanguageOption({
  code,
  name,
  href,
  current,
  className,
  onSelect,
}: ReturnType<typeof useLanguages>[number] & { className: string; onSelect: () => void }) {
  const content = (
    <>
      <span>{name}</span>
      {current && <CheckIcon className="size-3.5 text-primary" aria-hidden />}
    </>
  );

  if (current) {
    return (
      <button type="button" aria-current="true" onClick={onSelect} className={`${className} hover:cursor-pointer`}>
        {content}
      </button>
    );
  }

  return (
    <Link href={href} hrefLang={code} lang={code} replace scroll={false} onClick={onSelect} className={className}>
      {content}
    </Link>
  );
}

/** Desktop: a square button with a dropdown list. */
export function LanguageButton() {
  const t = useTranslations("menu");
  const languages = useLanguages();
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const listId = useId();

  useEffect(() => {
    if (!open) return;

    function onPointerDown(event: PointerEvent) {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key !== "Escape") return;
      setOpen(false);
      buttonRef.current?.focus();
    }

    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  return (
    <div ref={rootRef} className="relative">
      <button
        ref={buttonRef}
        type="button"
        aria-label={t("selectLanguage")}
        aria-haspopup="true"
        aria-expanded={open}
        aria-controls={listId}
        onClick={() => setOpen((value) => !value)}
        className="flex size-10 items-center justify-center rounded-lg border border-border bg-surface text-foreground transition-colors hover:border-foreground-muted hover:cursor-pointer"
      >
        <GlobeIcon className="size-5" />
      </button>

      {/* Always rendered (hidden with `invisible`) so it can fade, and so the links of the other languages are prefetched. */}
      <div
        id={listId}
        className={`absolute right-0 top-full mt-2 min-w-44 origin-top-right rounded-lg border border-border bg-surface p-1 shadow-xl shadow-black/20 transition duration-150 ${
          open ? "visible scale-100 opacity-100" : "invisible scale-95 opacity-0"
        }`}
      >
        {languages.map((language) => (
          <LanguageOption
            key={language.code}
            {...language}
            onSelect={() => setOpen(false)}
            className={`flex items-center justify-between gap-6 rounded-md px-3 py-2 text-nav transition-colors hover:bg-elevated ${
              language.current ? "text-foreground" : "text-foreground-secondary"
            }`}
          />
        ))}
      </div>
    </div>
  );
}

/**
 * Mobile menu (and settings): a wide row that unfolds into the list of languages.
 * `onPick` runs when another language is chosen, before the page is swapped.
 */
export function LanguageAccordion({ onPick }: { onPick: () => void }) {
  const t = useTranslations("menu");
  const languages = useLanguages();
  const [open, setOpen] = useState(false);
  const listId = useId();

  return (
    <div className="w-full overflow-hidden rounded-lg border border-border bg-surface">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={listId}
        onClick={() => setOpen((value) => !value)}
        className="flex h-14 w-full items-center gap-4 px-4 text-left hover:cursor-pointer"
      >
        <GlobeIcon className="size-5 shrink-0" />
        <span className="flex-1 text-body text-foreground">{t("selectLanguage")}</span>
        <ChevronIcon
          className={`size-3 shrink-0 text-foreground-secondary transition-transform duration-200 ${
            open ? "-rotate-90" : "rotate-90"
          }`}
        />
      </button>

      {/* 0fr -> 1fr animates the height without measuring it. */}
      <div
        id={listId}
        className={`grid transition-[grid-template-rows] duration-200 ease-out ${open ? "grid-rows-[1fr]" : "grid-rows-[0fr]"}`}
      >
        <div className="min-h-0 overflow-hidden" inert={!open}>
          <div className="flex flex-col border-t border-border p-1">
            {languages.map((language) => (
              <LanguageOption
                key={language.code}
                {...language}
                onSelect={() => {
                  if (!language.current) onPick();
                }}
                className={`flex items-center justify-between rounded-md px-3 py-3 text-body transition-colors active:bg-elevated ${
                  language.current ? "text-foreground" : "text-foreground-secondary"
                }`}
              />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
