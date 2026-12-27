"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import MainLogo from "@/public/icons/logoMain.svg";
import MenuIcon from "@/src/icons/burger.svg";
import CloseIcon from "@/src/icons/close.svg";
import { localePath } from "@/src/lib/localePath";
import { LanguageAccordion, LanguageButton } from "./LanguageMenu";
import { clearMenuReopen, requestMenuReopen, shouldReopenMenu } from "./menuReopen";
import { ThemeButton, ThemeSwitch } from "./ThemeToggle";
import { useMenuLock } from "./useMenuLock";

const trim = (path: string) => path.replace(/\/+$/, "");

export function Header() {
  const t = useTranslations("menu");
  const locale = useLocale();
  const pathname = usePathname();
  // Open again right after a language switch from the menu (see menuReopen.ts).
  const [open, setOpen] = useState(shouldReopenMenu);
  const headerRef = useRef<HTMLElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);

  useMenuLock(open, headerRef, panelRef);

  useEffect(() => clearMenuReopen(), []);

  useEffect(() => {
    if (!open) return;

    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") setOpen(false);
    }

    // The menu is for narrow screens only (`lg:hidden`): when the window grows past that,
    // close it so the page is not left locked behind a panel that is no longer there.
    const desktop = window.matchMedia("(min-width: 1024px)");
    function onDesktopChange(event: MediaQueryListEvent) {
      if (event.matches) setOpen(false);
    }

    document.addEventListener("keydown", onKeyDown);
    desktop.addEventListener("change", onDesktopChange);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      desktop.removeEventListener("change", onDesktopChange);
    };
  }, [open]);

  const links = [
    { href: localePath(locale, "/"), label: t("home") },
    { href: localePath(locale, "/plans/"), label: t("plans") },
  ];
  const agentHref = localePath(locale, "/chat/");

  return (
    <>
      <header ref={headerRef} className="fixed inset-x-0 top-0 z-40 h-14 border-b border-border bg-background/95 backdrop-blur">
        <div className="mx-auto flex h-full max-w-6xl items-center justify-between gap-6 px-6">
          <Link
            href={localePath(locale, "/")}
            className="flex items-center gap-2"
            aria-label="Zeyrix"
            onClick={() => setOpen(false)}
          >
            <MainLogo className="size-7 text-primary" />
            <span className="font-display-en text-h2 font-light">zeyrix</span>
          </Link>

          <nav className="hidden items-center gap-8 text-nav lg:flex" aria-label={t("navLabel")}>
            {links.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                aria-current={trim(pathname) === trim(link.href) ? "page" : undefined}
                className={`transition hover:text-primary ${
                  trim(pathname) === trim(link.href) ? "text-primary" : "text-foreground-secondary"
                }`}
              >
                {link.label}
              </Link>
            ))}
          </nav>

          <div className="hidden items-center gap-3 lg:flex">
            <ThemeButton />
            <LanguageButton />
            <Link
              href={agentHref}
              className="rounded-lg bg-primary px-5 py-2.5 text-btn text-on-primary transition hover:bg-primary-hover"
            >
              {t("openAgent")}
            </Link>
          </div>

          <button
            type="button"
            className="-mr-2 p-2 lg:hidden hover:cursor-pointer"
            aria-label={open ? t("closeMenu") : t("openMenu")}
            aria-expanded={open}
            onClick={() => setOpen((value) => !value)}
          >
            {open ? <CloseIcon className="size-4" /> : <MenuIcon className="size-4.5" />}
          </button>
        </div>
      </header>

      {/* Not inside the header: its backdrop-blur makes the header the containing block of fixed
          children, which would shrink this panel to the height of the header. */}
      {open && (
        <div
          ref={panelRef}
          className="fixed inset-x-0 bottom-0 top-14 z-50 flex overflow-y-auto overscroll-contain bg-background px-6 py-8 lg:hidden"
        >
          {/* my-auto centers the column and, unlike justify-center, never cuts its top off on a short screen */}
          <div className="mx-auto my-auto flex w-full max-w-sm flex-col items-center gap-8">
            <nav className="flex w-full flex-col" aria-label={t("navLabel")}>
              {links.map((link) => (
                <Link
                  key={link.href}
                  href={link.href}
                  onClick={() => setOpen(false)}
                  className="border-b border-border py-4 text-center text-h3 text-foreground first:border-t"
                >
                  {link.label}
                </Link>
              ))}
            </nav>

            <div className="flex w-full flex-col gap-3">
              <ThemeSwitch />
              <LanguageAccordion onPick={requestMenuReopen} />
            </div>

            <Link
              href={agentHref}
              onClick={() => setOpen(false)}
              className="flex h-13 w-full items-center justify-center rounded-lg bg-primary text-btn text-on-primary"
            >
              {t("openAgent")}
            </Link>
          </div>
        </div>
      )}
    </>
  );
}
