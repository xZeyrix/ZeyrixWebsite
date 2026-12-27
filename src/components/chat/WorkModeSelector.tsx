"use client";

import { useTranslations } from "next-intl";
import EconomyIcon from "@/src/icons/work_economy.svg";
import StandardIcon from "@/src/icons/work_standard.svg";
import MaxIcon from "@/src/icons/work_max.svg";
import { useWorkMode } from "@/src/hooks/useWorkMode";
import { setWorkMode, type WorkMode } from "@/src/lib/workMode";
import { OptionSelector, type SelectorProps } from "./OptionSelector";

const MODES: { value: WorkMode; Icon: typeof EconomyIcon }[] = [
  { value: "economy", Icon: EconomyIcon },
  { value: "standard", Icon: StandardIcon },
  { value: "max", Icon: MaxIcon },
];

/** How much a request may spend: the strength of the models and of their reasoning. */
export function WorkModeSelector(props: SelectorProps) {
  const t = useTranslations("workMode");
  const mode = useWorkMode();

  return (
    <OptionSelector
      {...props}
      title={t("title")}
      lockedText={t("lockedInCall")}
      value={mode}
      onChange={setWorkMode}
      options={MODES.map(({ value, Icon }) => ({
        value,
        Icon,
        name: t(`${value}.name`),
        description: t(`${value}.description`),
      }))}
    />
  );
}
