"use client";

import { ReactNode } from "react";
import { AnimatePresence, motion } from "motion/react";
import ArrowIcon from "@/src/icons/arrowBasic.svg";

type StepFrameProps = {
  icon: ReactNode;
  /** Draw the connector line down to the next step. */
  showLine: boolean;
  label: ReactNode;
  /** Text color / state classes for the header row. */
  className?: string;
  pulse?: boolean;
  /** Expandable steps get a chevron and toggle `children` below the header. */
  expandable?: boolean;
  open?: boolean;
  onToggle?: () => void;
  children?: ReactNode;
};

/**
 * Shared layout of a step: icon + connector line on the left, label and an
 * expandable body on the right. The connector stretches over the expanded body,
 * so the chain stays continuous when a step is opened.
 */
export function StepFrame({
  icon,
  showLine,
  label,
  className = "text-foreground-muted",
  pulse = false,
  expandable = false,
  open = false,
  onToggle,
  children,
}: StepFrameProps) {
  const header = (
    <>
      <p
        className={`min-w-0 truncate text-start text-body-sm ${
          expandable ? "group-hover:underline" : ""
        } ${pulse ? "animate-pulse" : ""}`}
      >
        {label}
      </p>
      {expandable && (
        <ArrowIcon
          className={`size-2 shrink-0 transition-transform ${open ? "rotate-90" : ""}`}
        />
      )}
    </>
  );

  return (
    <div className={`flex w-full max-w-120 items-stretch gap-2 ${className}`}>
      <div className="relative flex w-3 shrink-0 flex-col items-center">
        <div className="relative z-10 mt-1 flex size-3 shrink-0 items-center justify-center bg-surface">
          {icon}
        </div>
        {showLine && <div className="w-0.5 flex-1 -mb-1 bg-foreground-muted" />}
      </div>

      <div className="min-w-0 flex-1">
        {expandable ? (
          <button
            type="button"
            aria-expanded={open}
            onClick={onToggle}
            className="group flex w-full min-w-0 items-center gap-2 pb-2 hover:cursor-pointer"
          >
            {header}
          </button>
        ) : (
          <div className="flex w-full min-w-0 items-center gap-2 pb-2">
            {header}
          </div>
        )}

        <AnimatePresence initial={false}>
          {expandable && open && (
            <motion.div
              key="body"
              className="overflow-hidden"
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: "auto", opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              transition={{ duration: 0.25 }}
            >
              <div className="pb-3">{children}</div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}
