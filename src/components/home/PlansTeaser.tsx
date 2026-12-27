import { useLocale, useTranslations } from "next-intl";
import { ButtonLink } from "@/src/components/reusable/ButtonLink";
import { localePath } from "@/src/lib/localePath";

export function PlansTeaser() {
  const t = useTranslations("home.plans");
  const locale = useLocale();

  return (
    <section className="bg-surface">
      <div className="mx-auto flex w-full max-w-6xl flex-col items-start gap-6 px-6 py-20 md:flex-row md:items-center md:justify-between">
        <div className="flex max-w-2xl flex-col gap-2">
          <p className="text-overline uppercase text-primary">{t("overline")}</p>
          <h2 className="text-h1 text-foreground">{t("title")}</h2>
          <p className="text-body text-foreground-muted">{t("text")}</p>
        </div>
        <ButtonLink href={localePath(locale, "/plans/")} variant="secondary" className="shrink-0">
          {t("button")}
        </ButtonLink>
      </div>
    </section>
  );
}
