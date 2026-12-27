import { useTranslations } from "next-intl";

const STEPS = ["connect", "ask", "review"] as const;

export function Steps() {
  const t = useTranslations("home.steps");

  return (
    <section className="bg-surface">
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-10 px-6 py-20">
        <div className="flex max-w-2xl flex-col gap-2">
          <p className="text-overline uppercase text-primary">{t("overline")}</p>
          <h2 className="text-h1 text-foreground">{t("title")}</h2>
        </div>

        <ol className="grid gap-8 md:grid-cols-3">
          {STEPS.map((key, index) => (
            <li key={key} className="flex flex-col gap-2">
              <span className="font-display-en text-display text-primary">{String(index + 1).padStart(2, "0")}</span>
              <h3 className="text-h3 text-foreground">{t(`items.${key}.title`)}</h3>
              <p className="text-body text-foreground-muted">{t(`items.${key}.text`)}</p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
