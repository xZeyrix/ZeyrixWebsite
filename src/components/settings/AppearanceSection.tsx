"use client";

import { useTranslations } from "next-intl";
import { LanguageAccordion } from "@/src/components/header/LanguageMenu";
import { ThemeSwitch } from "@/src/components/header/ThemeToggle";
import { keepSettingsOpen } from "./reopen";

export function AppearanceSection() {
  const t = useTranslations("settings");

  return (
    <div className="flex flex-col gap-10">
      <section className="flex flex-col gap-3">
        <h3 className="text-h4 text-foreground">{t("theme")}</h3>
        <ThemeSwitch />
      </section>

      <section className="flex flex-col gap-3">
        <h3 className="text-h4 text-foreground">{t("language")}</h3>
        <LanguageAccordion onPick={keepSettingsOpen} />
      </section>
    </div>
  );
}
