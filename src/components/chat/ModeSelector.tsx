"use client";

import { useTranslations } from "next-intl";
import AutoIcon from "@/src/icons/auto.svg";
import ManualIcon from "@/src/icons/manual.svg";
import { useAgentMode } from "@/src/hooks/useAgentMode";
import { setAgentMode, type AgentMode } from "@/src/lib/agentMode";
import { OptionSelector, type SelectorProps } from "./OptionSelector";

const MODES: { value: AgentMode; Icon: typeof AutoIcon }[] = [
  { value: "manual", Icon: ManualIcon },
  { value: "auto", Icon: AutoIcon },
];

/** How potentially dangerous actions of the agent are approved. */
export function ModeSelector(props: SelectorProps) {
  const t = useTranslations("agentMode");
  const mode = useAgentMode();

  return (
    <OptionSelector
      {...props}
      title={t("title")}
      lockedText={t("lockedInCall")}
      value={mode}
      onChange={setAgentMode}
      options={MODES.map(({ value, Icon }) => ({
        value,
        Icon,
        name: t(`${value}.name`),
        description: t(`${value}.description`),
      }))}
    />
  );
}
