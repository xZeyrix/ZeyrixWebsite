import { useLocale, useTranslations } from "next-intl";
import { ButtonLink } from "@/src/components/reusable/ButtonLink";
import { localePath } from "@/src/lib/localePath";

export function FinalCta() {
  const t = useTranslations("home.cta");
  const locale = useLocale();

  return (
    <section className="flex flex-col items-center gap-6 bg-primary px-6 py-16 text-center">
      <h2 className="text-h1 text-on-primary">{t("title")}</h2>
      <p className="max-w-xl text-body text-on-primary">{t("text")}</p>
      <ButtonLink href={localePath(locale, "/chat/")} variant="dark">
        {t("button")}
      </ButtonLink>
    </section>
  );
}
