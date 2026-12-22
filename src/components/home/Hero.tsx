import { useLocale, useTranslations } from "next-intl";
import { ButtonLink } from "@/src/components/reusable/ButtonLink";
import { localePath } from "@/src/lib/localePath";
import { HeroBackground } from "./HeroBackground";

export function Hero() {
  const t = useTranslations("home.hero");
  const locale = useLocale();

  return (
    <section className="relative flex min-h-dvh flex-col items-center justify-center gap-8 px-6 pb-16 pt-24 text-center">
      <HeroBackground />

      <div className="flex max-w-4xl flex-col gap-3">
        <p className="text-overline uppercase text-primary">{t("overline")}</p>
        <h1 className={`${locale === "en" ? "font-display-en" : "font-display-ru"} text-display`}>{t("title")}</h1>
      </div>

      <p className="max-w-2xl text-body-lg text-foreground-secondary">{t("description")}</p>

      <div className="flex w-full max-w-sm flex-col gap-4 sm:max-w-none sm:flex-row sm:justify-center">
        <ButtonLink href={localePath(locale, "/chat/")}>{t("primary")}</ButtonLink>
        <ButtonLink href={localePath(locale, "/plans/")} variant="secondary">
          {t("secondary")}
        </ButtonLink>
      </div>
    </section>
  );
}
