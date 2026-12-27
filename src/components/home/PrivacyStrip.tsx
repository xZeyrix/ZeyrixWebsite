import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { localePath } from "@/src/lib/localePath";

const POINTS = ["free", "plus", "pro"] as const;

export function PrivacyStrip() {
  const t = useTranslations("home.privacy");
  const locale = useLocale();

  return (
    <section className="mx-auto flex w-full max-w-6xl flex-col gap-10 px-6 py-20">
      <div className="flex max-w-2xl flex-col gap-2">
        <p className="text-overline uppercase text-primary">{t("overline")}</p>
        <h2 className="text-h1 text-foreground">{t("title")}</h2>
        <p className="text-body text-foreground-muted">{t("text")}</p>
      </div>

      <div className="grid gap-6 md:grid-cols-3">
        {POINTS.map((key) => (
          <div key={key} className="flex flex-col gap-2 border-l-2 border-primary-outline pl-5">
            <h3 className="text-h4 text-foreground">{t(`points.${key}.title`)}</h3>
            <p className="text-body-sm text-foreground-muted">{t(`points.${key}.text`)}</p>
          </div>
        ))}
      </div>

      <Link
        href={localePath(locale, "/legal/privacy-policy/")}
        className="w-fit text-body-sm text-primary underline underline-offset-4 transition hover:text-primary-hover"
      >
        {t("link")}
      </Link>
    </section>
  );
}
