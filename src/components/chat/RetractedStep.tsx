"use client";

import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { useTranslations } from "next-intl";
import ShieldAlertIcon from "@/src/icons/shield-alert.svg";
import type { AgentStep } from "@/src/types/chat";
import { MarkdownMessage } from "./MarkdownMessage";
import { StepFrame } from "./StepFrame";

/** How long the withdrawn text stays visible (struck through) before it folds. */
const RETRACT_HOLD_MS = 900;
const FOLD = { duration: 0.4, ease: [0.4, 0, 0.2, 1] } as const;

/** Retractions whose fold animation already started, so a remount never replays it. */
const playedRetractions = new Set<string>();

/**
 * A text block the backend withdrew (`retracted_text` step).
 *
 * When the user was watching that text stream (`animate`), it first shows
 * dimmed and struck through right where it was streaming, then folds up into a
 * compact step row. Loaded from history, or replayed after a reload /
 * resubscribe, it is just the row. The withdrawn text is only visible when the user
 * expands the row.
 */
export function RetractedStep({
  id,
  label,
  isLast,
  isNextReasoning,
  animate,
}: Pick<AgentStep, "id" | "label" | "isLast" | "isNextReasoning"> & {
  animate?: boolean;
}) {
  const t = useTranslations("agentSteps");
  const [settled, setSettled] = useState(
    !animate || playedRetractions.has(id),
  );
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (settled) return;
    playedRetractions.add(id);
    const reduce = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;
    const timer = setTimeout(
      () => setSettled(true),
      reduce ? 200 : RETRACT_HOLD_MS,
    );
    return () => clearTimeout(timer);
  }, [settled, id]);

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
        <StepFrame
          icon={<ShieldAlertIcon className="size-3.5 text-warning" />}
          // Same rule as tool steps: no connector into a reasoning block.
          showLine={!isLast && !isNextReasoning}
          label={t("retracted")}
          expandable
          open={open}
          onToggle={() => setOpen((prev) => !prev)}
        >
          <div className="border-l-2 border-border pl-3 text-foreground-muted">
            <MarkdownMessage text={label} />
          </div>
        </StepFrame>
      </motion.div>
    </div>
  );
}
