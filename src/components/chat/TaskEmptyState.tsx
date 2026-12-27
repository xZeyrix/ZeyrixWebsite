"use client";

import { useTranslations } from "next-intl";
import { motion } from "motion/react";
import CalendarClockIcon from "@/src/icons/calendar-clock.svg";
import RepeatIcon from "@/src/icons/repeat.svg";
import { ScheduleType } from "@/src/types/chat";

type TaskEmptyStateProps = {
  scheduleType?: ScheduleType;
  isActive?: boolean;
  isTaskRunning?: boolean;
};

/**
 * Shown instead of an empty chat while a scheduled task has no executions.
 * The start time lives in the bottom status bar, so this stays a quiet icon.
 */
export function TaskEmptyState({
  scheduleType,
  isActive = true,
  isTaskRunning = false,
}: TaskEmptyStateProps) {
  const t = useTranslations("taskPanel");

  const Icon = scheduleType === "recurring" ? RepeatIcon : CalendarClockIcon;

  const title = isTaskRunning
    ? t("emptyRunningTitle")
    : !isActive
      ? t("emptyInactiveTitle")
      : t("emptyTitle");

  return (
    <motion.div
      className="flex flex-col items-center gap-3 text-center"
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
    >
      <div className="flex size-16 items-center justify-center rounded-full bg-surface">
        <Icon
          className={`size-7 opacity-60 ${isActive ? "text-primary" : "text-foreground-muted"}`}
        />
      </div>
      <p className="text-body-sm text-foreground-muted">{title}</p>
    </motion.div>
  );
}
