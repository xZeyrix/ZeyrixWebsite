"use client";

import { useSyncExternalStore } from "react";
import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { localePath } from "@/src/lib/localePath";

// The site sets only the cookies it needs to work, so the notice is informational:
// one button, and the choice is remembered in a cookie of its own for a year.
const COOKIE_NAME = "cookie_notice";
const MAX_AGE_SECONDS = 60 * 60 * 24 * 365;

// "5. Cookies and Browser Storage" in the privacy policy (sections are numbered from 1 in every language).
const POLICY_COOKIES_SECTION = "legal-section-5";

const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function isAcknowledged() {
  return document.cookie.split("; ").includes(`${COOKIE_NAME}=1`);
}

// On the server (and the first client render) the notice counts as seen, so it never flashes
// for a returning visitor and the markup matches on hydration.
function isAcknowledgedOnServer() {
  return true;
}

function acknowledge() {
  const secure = window.location.protocol === "https:" ? "; Secure" : "";
  document.cookie = `${COOKIE_NAME}=1; Path=/; Max-Age=${MAX_AGE_SECONDS}; SameSite=Lax${secure}`;
  listeners.forEach((listener) => listener());
}

export function CookieBanner() {
  const t = useTranslations("cookieBanner");
  const locale = useLocale();
  const acknowledged = useSyncExternalStore(
    subscribe,
    isAcknowledged,
    isAcknowledgedOnServer,
  );

  if (acknowledged) return null;

  return (
    <section
      aria-label={t("label")}
      // z-45: above the site header (z-40) but under the mobile sidebar drawer (z-50) and the modals,
      // so the notice never covers the bottom of the drawer (its list and the account button).
      className="fixed inset-x-3 bottom-3 z-45 mx-auto flex max-w-175 flex-col items-center gap-4 rounded-3xl border border-border bg-surface px-6 py-6 text-center shadow-2xl shadow-black/50 light:shadow-black/15 sm:bottom-4"
    >
      <div className="flex flex-col items-center gap-2">
        <p className="text-body-sm text-foreground-secondary">{t("text")}</p>
        <Link
          href={`${localePath(locale, "/legal/privacy-policy/")}#${POLICY_COOKIES_SECTION}`}
          className="text-body-sm text-primary transition hover:text-primary-hover"
        >
          {t("link")}
        </Link>
      </div>

      <button
        type="button"
        onClick={acknowledge}
        className="h-10 w-full max-w-72 cursor-pointer rounded-lg bg-primary px-6 text-btn text-on-primary transition hover:bg-primary-hover"
      >
        {t("accept")}
      </button>
    </section>
  );
}
