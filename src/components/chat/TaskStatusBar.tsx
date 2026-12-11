"use client";

import { useLocale, useTranslations } from "next-intl";
import StopIcon from "@/src/icons/stop.svg";
import CalendarClockIcon from "@/src/icons/calendar-clock.svg";
import RepeatIcon from "@/src/icons/repeat.svg";
import { ScheduleType } from "@/src/types/chat";
import { useNow } from "@/src/hooks/useNow";
import {
  formatTaskDateTime,
  formatTaskRelative,
  isInPast,
} from "@/src/lib/taskTime";

type TaskStatusBarProps = {
  scheduleType?: ScheduleType;
  nextRunAt?: string | null;
  isActive?: boolean;
  isTaskRunning?: boolean;
  onCancelTask?: () => void;
  cancelling?: boolean;
};

/**
 * Bottom bar of a scheduled task. Takes the place of the compose box (tasks are
 * read-only) and uses the same shape, so the chat and task views feel alike.
 */
export function TaskStatusBar({
  scheduleType,
  nextRunAt,
  isActive = true,
  isTaskRunning = false,
  onCancelTask,
  cancelling = false,
}: TaskStatusBarProps) {
  const t = useTranslations("taskPanel");
  const locale = useLocale();
  useNow();

  const typeLabel =
    scheduleType === "recurring" ? t("recurring") : t("once");
  const TypeIcon = scheduleType === "recurring" ? RepeatIcon : CalendarClockIcon;

  let title: string;
  let subtitle: string;
  let dot: "running" | "scheduled" | "inactive";

  if (isTaskRunning) {
    dot = "running";
    title = t("runningNow");
    subtitle = typeLabel;
  } else if (!isActive) {
    dot = "inactive";
    title = t("inactive");
    subtitle =
      scheduleType === "recurring"
        ? t("inactiveRecurring")
        : t("inactiveOnce");
  } else if (nextRunAt) {
    dot = "scheduled";
    if (isInPast(nextRunAt)) {
      title = t("startingSoon");
      subtitle = typeLabel;
    } else {
      title = t("nextRun", { time: formatTaskDateTime(nextRunAt, locale) });
      const relative = formatTaskRelative(nextRunAt, locale);
      subtitle = relative ? `${typeLabel} · ${relative}` : typeLabel;
    }
  } else {
    dot = "scheduled";
    title = t("scheduled");
    subtitle = typeLabel;
  }

  return (
    <div className="shrink-0 bg-background px-6 pb-3 w-full flex justify-center">
      <div className="max-w-190 w-full border border-border rounded-2xl px-4 py-3 flex items-center gap-3">
        <div className="size-8 shrink-0 rounded-lg border border-border bg-surface flex items-center justify-center">
          <TypeIcon
            className={`size-4 ${isActive ? "text-foreground-secondary" : "text-foreground-muted"}`}
          />
        </div>

        <div className="min-w-0 flex-1">
          <p
            className={`flex items-center gap-2 text-body-sm ${
              dot === "inactive" ? "text-foreground-muted" : "text-foreground"
            }`}
          >
            <span className="relative flex size-2 shrink-0">
              {dot === "running" && (
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-primary opacity-60" />
              )}
              <span
                className={`relative inline-flex size-2 rounded-full ${
                  dot === "inactive" ? "bg-foreground-muted/60" : "bg-primary"
                }`}
              />
            </span>
            <span className="truncate">{title}</span>
          </p>
          <p className="text-caption text-foreground-muted truncate">
            {subtitle}
          </p>
        </div>

        {isTaskRunning && onCancelTask && (
          <button
            type="button"
            disabled={cancelling}
            onClick={onCancelTask}
            aria-label={cancelling ? t("stopping") : t("stop")}
            title={cancelling ? t("stopping") : t("stop")}
            className="size-8 shrink-0 rounded-lg flex items-center justify-center bg-primary cursor-pointer hover:bg-primary-hover transition-colors disabled:cursor-not-allowed disabled:bg-primary/50"
          >
            {cancelling ? (
              <span className="size-4 animate-spin rounded-full border-2 border-primary-surface/40 border-t-primary-surface" />
            ) : (
              <StopIcon className="size-4 text-primary-surface" />
            )}
          </button>
        )}
      </div>
    </div>
  );
}
