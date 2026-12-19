"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import MainLogo from "@/public/icons/logoMain.svg";
import MenuIcon from "@/src/icons/burger.svg";
import CloseIcon from "@/src/icons/close.svg";
import { localePath } from "@/src/lib/localePath";
import { LanguageSwitch } from "./LanguageSwitch";

const trim = (path: string) => path.replace(/\/+$/, "");

export function Header() {
  const t = useTranslations("menu");
  const locale = useLocale();
  const pathname = usePathname();
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return;

    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") setOpen(false);
    }

    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [open]);

  const links = [
    { href: localePath(locale, "/"), label: t("home") },
    { href: localePath(locale, "/plans/"), label: t("plans") },
  ];
  const agentHref = localePath(locale, "/chat/");

  return (
    <header className="fixed inset-x-0 top-0 z-40 h-14 border-b border-border bg-background/95 backdrop-blur">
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

        <div className="hidden items-center gap-4 lg:flex">
          <LanguageSwitch />
          <Link
            href={agentHref}
            className="rounded-lg bg-primary px-5 py-2.5 text-btn text-background transition hover:bg-primary-hover"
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

      {open && (
        <div className="fixed inset-x-0 bottom-0 top-14 flex flex-col gap-8 overflow-y-auto bg-background px-6 py-8 lg:hidden">
          <nav className="flex flex-col" aria-label={t("navLabel")}>
            {links.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                onClick={() => setOpen(false)}
                className="border-b border-border py-4 text-h3 text-foreground"
              >
                {link.label}
              </Link>
            ))}
          </nav>

          <LanguageSwitch className="self-start" />

          <Link
            href={agentHref}
            onClick={() => setOpen(false)}
            className="flex h-13 items-center justify-center rounded-lg bg-primary text-btn text-background"
          >
            {t("openAgent")}
          </Link>
        </div>
      )}
    </header>
  );
}
