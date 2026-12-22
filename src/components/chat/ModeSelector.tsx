"use client";

import { useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { AnimatePresence, motion } from "motion/react";
import AutoIcon from "@/src/icons/auto.svg";
import ManualIcon from "@/src/icons/manual.svg";
import CheckIcon from "@/src/icons/check.svg";
import { useAgentMode } from "@/src/hooks/useAgentMode";
import { setAgentMode, type AgentMode } from "@/src/lib/agentMode";

const MODES: { value: AgentMode; Icon: typeof AutoIcon }[] = [
  { value: "manual", Icon: ManualIcon },
  { value: "auto", Icon: AutoIcon },
];

type ModeSelectorProps = {
  /** Where the list opens relative to the button, and which edges are aligned. */
  placement: "top-left" | "bottom-right";
  /** The mode is shown but cannot be changed (a call keeps the mode it started with). */
  locked?: boolean;
};

export function ModeSelector({ placement, locked = false }: ModeSelectorProps) {
  const t = useTranslations("agentMode");
  const mode = useAgentMode();
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const CurrentIcon = mode === "auto" ? AutoIcon : ManualIcon;

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  return (
    <div ref={rootRef} className="relative shrink-0">
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-expanded={open}
        aria-label={`${t("title")}: ${t(`${mode}.name`)}`}
        className="h-8 px-2 flex items-center gap-1.5 rounded-lg text-caption text-foreground-secondary hover:bg-elevated hover:cursor-pointer transition-colors"
      >
        <CurrentIcon className="size-4" />
        <span>{t(`${mode}.name`)}</span>
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, scale: 0.97 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.97 }}
            transition={{ duration: 0.14 }}
            className={`
              absolute z-20 w-72 p-1.5 rounded-2xl border border-border bg-surface text-left
              shadow-xl shadow-black/30 light:shadow-black/10
              ${placement === "top-left" ? "bottom-full left-0 mb-2 origin-bottom-left" : "top-full right-0 mt-2 origin-top-right"}
            `}
          >
            <p className="px-2.5 pt-1.5 pb-2 text-caption text-foreground-muted">
              {t("title")}
            </p>
            {MODES.map(({ value, Icon }) => (
              <button
                key={value}
                type="button"
                disabled={locked}
                aria-pressed={mode === value}
                onClick={() => {
                  setAgentMode(value);
                  setOpen(false);
                }}
                className={`
                  w-full flex items-start gap-3 p-2.5 rounded-xl text-left transition-colors
                  enabled:hover:cursor-pointer enabled:hover:bg-elevated disabled:opacity-60
                  ${mode === value ? "bg-elevated" : ""}
                `}
              >
                <Icon
                  className={`size-6 shrink-0 mt-0.5 ${mode === value ? "text-primary" : "text-foreground-muted"}`}
                />
                <span className="flex-1 min-w-0">
                  <span className="block text-body-sm font-medium text-foreground">
                    {t(`${value}.name`)}
                  </span>
                  <span className="block text-caption text-foreground-muted">
                    {t(`${value}.description`)}
                  </span>
                </span>
                {mode === value && (
                  <CheckIcon className="size-3 shrink-0 mt-1.5 text-primary" />
                )}
              </button>
            ))}
            {locked && (
              <p className="px-2.5 py-1.5 text-caption text-warning">
                {t("lockedInCall")}
              </p>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
