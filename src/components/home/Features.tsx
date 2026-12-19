import { useTranslations } from "next-intl";
import ChatIcon from "@/src/icons/chat.svg";
import ShieldIcon from "@/src/icons/shield-alert.svg";
import DatabaseIcon from "@/src/icons/database.svg";
import ScheduleIcon from "@/src/icons/calendar-clock.svg";

const FEATURES = [
  { key: "ask", Icon: ChatIcon },
  { key: "control", Icon: ShieldIcon },
  { key: "databases", Icon: DatabaseIcon },
  { key: "automation", Icon: ScheduleIcon },
] as const;

export function Features() {
  const t = useTranslations("home.features");

  return (
    <section className="mx-auto flex w-full max-w-6xl flex-col gap-10 px-6 py-20">
      <div className="flex max-w-2xl flex-col gap-2">
        <p className="text-overline uppercase text-primary">{t("overline")}</p>
        <h2 className="text-h1 text-foreground">{t("title")}</h2>
      </div>

      <div className="grid gap-6 sm:grid-cols-2">
        {FEATURES.map(({ key, Icon }) => (
          <article key={key} className="flex flex-col gap-4 rounded-2xl border border-border bg-surface p-6 sm:p-8">
            <div className="flex size-11 items-center justify-center rounded-xl bg-primary-surface text-primary">
              <Icon className="size-5" aria-hidden />
            </div>
            <h3 className="text-h3 text-foreground">{t(`items.${key}.title`)}</h3>
            <p className="text-body text-foreground-muted">{t(`items.${key}.text`)}</p>
          </article>
        ))}
      </div>
    </section>
  );
}
