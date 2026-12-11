"use client";

import { useLocale, useTranslations } from "next-intl";
import { motion } from "motion/react";
import CalendarClockIcon from "@/src/icons/calendar-clock.svg";
import RepeatIcon from "@/src/icons/repeat.svg";
import { ScheduleType } from "@/src/types/chat";
import { useNow } from "@/src/hooks/useNow";
import {
  formatTaskDateTime,
  formatTaskRelative,
  isInPast,
} from "@/src/lib/taskTime";

type TaskEmptyStateProps = {
  scheduleType?: ScheduleType;
  nextRunAt?: string | null;
  isActive?: boolean;
  isTaskRunning?: boolean;
};

/** Shown instead of an empty chat while a scheduled task has no executions. */
export function TaskEmptyState({
  scheduleType,
  nextRunAt,
  isActive = true,
  isTaskRunning = false,
}: TaskEmptyStateProps) {
  const t = useTranslations("taskPanel");
  const locale = useLocale();
  useNow();

  const Icon = scheduleType === "recurring" ? RepeatIcon : CalendarClockIcon;
  const typeLabel =
    scheduleType === "recurring" ? t("recurring") : t("once");

  let title = t("emptyTitle");
  let text: string | null = null;
  let highlight: string | null = null;
  let hint: string | null = null;

  if (isTaskRunning) {
    title = t("emptyRunningTitle");
    text = t("emptyRunningText");
  } else if (!isActive) {
    title = t("emptyInactiveTitle");
    text = t("emptyInactiveText");
  } else if (nextRunAt && !isInPast(nextRunAt)) {
    text = t("emptyScheduledText");
    highlight = formatTaskDateTime(nextRunAt, locale);
    hint = formatTaskRelative(nextRunAt, locale);
  } else if (nextRunAt) {
    text = t("startingSoon");
  } else {
    text = t("emptyNoTimeText");
  }

  return (
    <motion.div
      className="flex max-w-sm flex-col items-center gap-4 text-center"
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
    >
      <div className="size-12 rounded-xl border border-border bg-surface flex items-center justify-center">
        <Icon
          className={`size-5 ${isActive ? "text-primary" : "text-foreground-muted"}`}
        />
      </div>

      <div className="flex flex-col gap-1.5">
        <h3 className="text-h3 text-foreground">{title}</h3>
        {text && (
          <p className="text-body-sm text-foreground-muted">{text}</p>
        )}
        {highlight && (
          <p className="text-h4 text-foreground-secondary">{highlight}</p>
        )}
        {hint && <p className="text-caption text-foreground-muted">{hint}</p>}
      </div>

      <span className="rounded-md border border-border px-2 py-0.5 text-caption text-foreground-muted">
        {typeLabel}
      </span>
    </motion.div>
  );
}
