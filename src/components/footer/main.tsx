import type { ReactNode } from "react";
import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { localePath } from "@/src/lib/localePath";

// The address the legal documents give for every request about the service and the data.
const CONTACT_EMAIL = "legal@zeyrix.co";

function Column({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-3">
      <h3 className="text-h4 text-foreground">{title}</h3>
      <ul className="flex flex-col gap-2 text-body-sm text-foreground-muted">{children}</ul>
    </div>
  );
}

export function Footer() {
  const t = useTranslations("footer");
  const locale = useLocale();

  const telegram = process.env.NEXT_PUBLIC_TELEGRAM_USERNAME;
  const whatsapp = process.env.NEXT_PUBLIC_WHATSAPP_PHONE;
  const linkClass = "transition hover:text-foreground";

  return (
    <footer className="border-t border-border bg-background">
      <div className="mx-auto flex max-w-6xl flex-col gap-10 px-6 py-12">
        <div className="grid gap-10 sm:grid-cols-2 lg:grid-cols-4">
          <div className="flex flex-col gap-2">
            <p className="font-display-en text-display font-light">zeyrix</p>
            <p className="max-w-60 text-body-sm text-foreground-muted">{t("slogan")}</p>
          </div>

          <Column title={t("product")}>
            <li>
              <Link href={localePath(locale, "/plans/")} className={linkClass}>
                {t("plans")}
              </Link>
            </li>
            <li>
              <Link href={localePath(locale, "/chat/")} className={linkClass}>
                {t("agent")}
              </Link>
            </li>
          </Column>

          <Column title={t("legal")}>
            <li>
              <Link href={localePath(locale, "/legal/privacy-policy/")} className={linkClass}>
                {t("privacyPolicy")}
              </Link>
            </li>
            <li>
              <Link href={localePath(locale, "/legal/terms-of-use/")} className={linkClass}>
                {t("termsOfUse")}
              </Link>
            </li>
          </Column>

          <Column title={t("contacts")}>
            {telegram && (
              <li>
                <a href={`https://t.me/${telegram}`} className={linkClass} rel="noopener noreferrer" target="_blank">
                  Telegram
                </a>
              </li>
            )}
            {whatsapp && (
              <li>
                <a href={`https://wa.me/${whatsapp}`} className={linkClass} rel="noopener noreferrer" target="_blank">
                  WhatsApp
                </a>
              </li>
            )}
            <li>
              <a href={`mailto:${CONTACT_EMAIL}`} className={linkClass}>
                {CONTACT_EMAIL}
              </a>
            </li>
          </Column>
        </div>

        <p className="border-t border-border pt-6 text-caption text-foreground-muted">
          © {new Date().getFullYear()} Zeyrix. {t("allRightsReserved")}.
        </p>
      </div>
    </footer>
  );
}
