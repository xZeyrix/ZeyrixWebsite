"use client";

import { useTranslations } from "next-intl";
import AgentIcon from "@/src/icons/tool.svg";
import TalkIcon from "@/src/icons/message.svg";
import { useLiveMode } from "@/src/hooks/useLiveMode";
import { setLiveMode, type LiveMode } from "@/src/lib/liveMode";

const MODES: { value: LiveMode; Icon: typeof AgentIcon }[] = [
  { value: "agent", Icon: AgentIcon },
  { value: "talk", Icon: TalkIcon },
];

/** Whether Chloe can act in the call or only talk; a call keeps the mode it started with. */
export function LiveModeSwitch({ locked = false }: { locked?: boolean }) {
  const t = useTranslations("liveMode");
  const mode = useLiveMode();

  return (
    <div className="w-full flex flex-col items-center gap-1.5 shrink-0">
      <div
        role="group"
        aria-label={t("title")}
        className="flex gap-1 p-1 rounded-xl border border-border bg-background/40"
      >
        {MODES.map(({ value, Icon }) => (
          <button
            key={value}
            type="button"
            disabled={locked}
            aria-pressed={mode === value}
            onClick={() => setLiveMode(value)}
            className={`
              h-8 px-3 flex items-center gap-1.5 rounded-lg text-caption transition-colors
              enabled:hover:cursor-pointer disabled:cursor-not-allowed
              ${mode === value ? "bg-elevated text-foreground" : "text-foreground-muted enabled:hover:text-foreground disabled:opacity-40"}
            `}
          >
            <Icon className={`size-4 ${mode === value ? "text-primary" : ""}`} />
            {t(`${value}.name`)}
          </button>
        ))}
      </div>
      <p className="text-caption text-foreground-muted text-center">
        {locked ? t("lockedInCall") : t(`${mode}.description`)}
      </p>
    </div>
  );
}
