"use client";

import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { useTranslations } from "next-intl";
import ShieldAlertIcon from "@/src/icons/shield-alert.svg";
import ArrowIcon from "@/src/icons/arrowBasic.svg";
import type { AgentStep } from "@/src/types/chat";
import { MarkdownMessage } from "./MarkdownMessage";

/** How long the withdrawn text stays visible (struck through) before it folds. */
const RETRACT_HOLD_MS = 900;
const FOLD = { duration: 0.4, ease: [0.4, 0, 0.2, 1] } as const;

/**
 * A text block the backend withdrew (`retracted_text` step).
 *
 * Arriving live, the text first shows dimmed and struck through right where it
 * was streaming, then folds up into a compact step row. When loaded from
 * history it is just the row. The withdrawn text is only visible when the user
 * expands the row.
 */
export function RetractedStep({
  label,
  isLast,
  isNextReasoning,
  isLive,
}: Pick<AgentStep, "label" | "isLast" | "isNextReasoning" | "isLive">) {
  const t = useTranslations("agentSteps");
  const [settled, setSettled] = useState(!isLive);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (settled) return;
    const reduce = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;
    const id = setTimeout(() => setSettled(true), reduce ? 200 : RETRACT_HOLD_MS);
    return () => clearTimeout(id);
  }, [settled]);

  return (
    <div>
      <AnimatePresence initial={false}>
        {!settled && (
          <motion.div
            key="draft"
            className="overflow-hidden"
            initial={false}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={FOLD}
          >
            <div className="pb-3 text-foreground opacity-45 line-through decoration-foreground-muted">
              <MarkdownMessage text={label} />
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <motion.div
        className="overflow-hidden"
        initial={false}
        animate={
          settled ? { height: "auto", opacity: 1 } : { height: 0, opacity: 0 }
        }
        transition={FOLD}
      >
        <button
          type="button"
          aria-expanded={open}
          onClick={() => setOpen((prev) => !prev)}
          className="group flex w-full max-w-100 items-start gap-2 text-foreground-muted hover:cursor-pointer"
        >
          <div className="relative flex w-3 shrink-0 flex-col items-center self-stretch">
            <div className="relative z-10 mt-1 flex size-3 shrink-0 items-center justify-center bg-surface">
              <ShieldAlertIcon className="size-3.5 text-warning" />
            </div>
            {/* Same rule as tool steps: no connector into a reasoning block. */}
            {!isLast && !isNextReasoning && (
              <div className="w-0.5 flex-1 -mb-1 bg-foreground-muted" />
            )}
          </div>

          <div className="flex min-w-0 flex-1 items-center gap-2 pb-2">
            <p className="min-w-0 truncate text-start text-body-sm group-hover:underline">
              {t("retracted")}
            </p>
            <ArrowIcon
              className={`size-2 shrink-0 transition-transform ${open ? "rotate-90" : ""}`}
            />
          </div>
        </button>

        <AnimatePresence initial={false}>
          {open && (
            <motion.div
              key="text"
              className="overflow-hidden"
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: "auto", opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              transition={{ duration: 0.25 }}
            >
              <div className="mb-3 ml-5 border-l-2 border-border pl-3 text-foreground-muted">
                <MarkdownMessage text={label} />
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </motion.div>
    </div>
  );
}
