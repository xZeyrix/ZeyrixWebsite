"use client";

import LikeIcon from "@/src/icons/like.svg";
import ErrorIcon from "@/src/icons/warning.svg";
import ArrowIcon from "@/src/icons/arrowBasic.svg";
import RetryIcon from "@/src/icons/retry.svg";

import { MessageAttachment } from "./Attachment";
import {
  Message,
  Attachment,
} from "@/src/types/chat";

import { useState, useEffect, SetStateAction } from "react";
import { useTranslations, useLocale } from "next-intl";
import { format } from "date-fns";
import { getDateFnsLocale } from "@/src/lib/date-fns-locale";
import { formatTaskDateTime } from "@/src/lib/taskTime";
import { AssistantContent, stripFileTags } from "./AssistantContent";
import { CopyButton } from "./Buttons";
import { Step } from "./AgentStep";
import { StepGroup, groupSteps } from "./StepGroup";
import { ApprovalCarousel } from "./ApprovalCarousel";
import { useConnection } from "../auth/ConnectionContext";
import { EMPTY_ERROR_CODE } from "@/src/lib/streamError";

/** Translates a key of the namespace it was taken from; what the helpers below need of `useTranslations`. */
type Translate = (key: string, values?: Record<string, string | number>) => string;

function useMessageTime(dateString: string): string {
  const t = useTranslations("message");
  const locale = useLocale();
  const dfLocale = getDateFnsLocale(locale);

  const date = new Date(dateString);
  const now = new Date();

  const isThisYear = date.getFullYear() === now.getFullYear();

  const isToday = date.toDateString() === now.toDateString();

  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);

  const isYesterday = date.toDateString() === yesterday.toDateString();

  const formatted = isThisYear
    ? format(date, `d MMM, HH:mm`, { locale: dfLocale })
    : format(date, `d MMM, yyyy, HH:mm`, { locale: dfLocale });
  const time = new Intl.DateTimeFormat(locale, {
    hour: "numeric",
    minute: "2-digit",
  }).format(date);

  if (isToday) {
    return `${t("today")}, ${time}`;
  }

  if (isYesterday) {
    return `${t("yesterday")}, ${time}`;
  }

  return formatted;
}

function UserMessage({
  id,
  attachments,
  text,
  time,
  status,
  notSent,
  retrySendMessage,
  setShouldScroll,
}: {
  id: string;
  attachments: Attachment[] | undefined;
  text: string;
  time: string;
  status: "pending" | "completed" | "error" | "approval_required" | "cancelled";
  notSent?: boolean;
  retrySendMessage?: (
    id: string,
    prompt: string,
    attachments: Attachment[],
    deleteFromLocal: boolean,
  ) => void;
  setShouldScroll?: (value: SetStateAction<boolean>) => void;
}) {
  const t = useTranslations("userMessage");
  const { access } = useConnection();

  return (
    <div className="flex flex-col items-end">
      <div className="bg-primary px-4 py-3 rounded-t-[20px] rounded-bl-[20px] rounded-br-sm max-w-[70%]">
        {attachments && attachments.length === 0 ? (
          <></>
        ) : (
          <div className="flex max-w-full gap-2 overflow-x-auto pb-1 scrollbar-thin overflow-y-hidden">
            {attachments?.map((attachment) => (
              <MessageAttachment key={attachment.fileId} {...attachment} />
            ))}
          </div>
        )}

        <p className="font-sans text-body text-on-primary whitespace-pre-line">
          {text}
        </p>

        <p className="mt-1 text-right font-sans text-caption text-on-primary/70">
          {time}
        </p>
      </div>

      {status === "error" && (
        <div className="mt-1.5 flex flex-col items-end gap-2 text-caption">
          {notSent && (
            <div className="flex items-center gap-1 text-error">
              <ErrorIcon className="size-3.5 shrink-0" />
              <p>{t("notSent")}</p>
            </div>
          )}

          {/* <button
              className="
                flex items-center gap-2
                text-foreground-secondary
                hover:text-foreground hover:cursor-pointer
                transition-colors
              "
              onClick={() => {
                
              }}
            >
              <RedactIcon className="size-3.5" />
              <span>Redact</span>
          </button> */}

          {retrySendMessage && (
            <button
              className={`
                flex items-center gap-2
                ${access === "disabled" ? "text-foreground-muted/90" : "text-foreground-secondary hover:text-foreground hover:cursor-pointer"}
                transition-colors
              `}
              disabled={access === "disabled"}
              onClick={() => {
                retrySendMessage(id, text, attachments || [], notSent || false);

                if (setShouldScroll) {
                  setShouldScroll(true);
                }
              }}
            >
              <RetryIcon className="size-3.5" />
              <p>{t("tryAgain")}</p>
            </button>
          )}
        </div>
      )}
    </div>
  );
}

/**
 * The backend may deliver a stopped generation as plain text with a status
 * other than "error" (e.g. the final event after a cancel). Detect the payload
 * itself so the stopped UI is shown instead of the raw JSON.
 */
function isStoppedPayload(text: string | null): boolean {
  if (text === null) {
    return false
  }

  const trimmed = text.trim();
  if (!trimmed.startsWith("{") || !trimmed.endsWith("}")) return false;
  try {
    const code = JSON.parse(trimmed)?.error_code;
    return code === "STOPPED_BY_USER" || code === "CLIENT_DISCONNECTED";
  } catch {
    return false;
  }
}

function adaptText(text: string, status: string, t: Translate): [string, string | null] {
  if (status !== "error") {
    return [text, null];
  }

  function generateContactUrl(errorCode: string, statusCode: string, requestId: string): string {
    const reportSubject = t("unknownErrorReportSubject")
    const reportBody = t("unknownErrorReportBody", {
      "errorCode": errorCode,
      "statusCode": statusCode,
      "requestId": requestId,
    });

    const contactUrl =
      `https://mail.google.com/mail/?view=cm&fs=1` +
      `&to=${encodeURIComponent("support@zeyrix.co")}` +
      `&su=${encodeURIComponent(reportSubject)}` +
      `&body=${encodeURIComponent(reportBody)}`;
    
    return contactUrl;
  }

  try {
    if (!text || !text.trim()) throw new Error(EMPTY_ERROR_CODE);
    const parsedText = JSON.parse(text);
    if (parsedText === null || typeof parsedText !== "object") {
      throw new Error("not an object");
    }

    const errorCode = String(
      parsedText["error_code"] ?? parsedText["code"] ?? "UNKNOWN_ERROR",
    );
    const statusCode = String(
      parsedText["status_code"] ?? parsedText["status"] ?? "null",
    );
    const requestId = String(parsedText["request_id"] ?? "null");
    const contactUrl = generateContactUrl(errorCode, statusCode, requestId);

    const systemMessage = () => {
      if (errorCode === "STOPPED_BY_USER" || errorCode === "CLIENT_DISCONNECTED") {
        return t("stoppedByUser");
      } else if (errorCode === "NO_AVAILABLE_MODEL") {
        return t("noAvailableModel");
      } else if (errorCode === "CREDITS_EXHAUSTED") {
        return t("creditsExhausted");
      } else if (errorCode === "RATE_LIMIT") {
        return t("rateLimit");
      } else if (errorCode === "SIGN_IN_REQUIRED") {
        return t("signInRequired");
      } else if (errorCode === "GUEST_ACCESS_DISABLED") {
        return t("guestAccessDisabled");
      } else if (errorCode === "FREE_TIER_DISABLED") {
        return t("freeTierDisabled");
      } else if (errorCode === "SERVICE_OVERLOADED") {
        return t("serviceOverloaded");
      } else if (errorCode === "AGENT_CONFLICT") {
        return t("agentConflict");
      } else if (errorCode === "SERVER_RESTARTED") {
        return t("serverRestarted");
      } else {
        return t("unknownError", {
          "errorCode": errorCode,
          "statusCode": statusCode,
          "requestId": requestId,
          "url": contactUrl,
        });
      }
    };

    return [systemMessage(), errorCode];

  } catch(error) {
    const errorCode =
      error instanceof Error && error.message === EMPTY_ERROR_CODE
        ? EMPTY_ERROR_CODE
        : "INVALID_ERROR_MESSAGE_STRUCTURE";
    const contactUrl = generateContactUrl(errorCode, "null", "null");

    return [t("unknownError", {
      "errorCode": errorCode,
      "statusCode": "null",
      "requestId": "null",
      "url": contactUrl,
    }), errorCode];
  }
}

function formatDuration(ms: number, t: Translate): string {
  const seconds = Math.max(0, Math.round(ms / 1000));

  if (seconds < 60) {
    return `${seconds}${t("s")}`;
  }

  const minutes = Math.floor(seconds / 60);
  const restSeconds = seconds % 60;

  return `${minutes}${t("m")} ${restSeconds}${t("s")}`;
}

/**
 * Live "Working for X" duration while status === pending.
 *
 * Work time = time accumulated by finished phases (processingSeconds) plus the
 * running phase. Time spent waiting for an approval is never counted, and the
 * value is derived from the message itself so it can not flash 0 right after
 * the approval is confirmed/rejected.
 */
function useWorkingDuration(
  status: Message["status"],
  createdAt: string,
  processingSeconds?: number,
  phaseStartedAt?: number,
  updatedAt?: string,
): number {
  const isPending = status === "pending";
  const [now, setNow] = useState(() => Date.now());
  // Fallback phase start when the message does not know it (e.g. after reload).
  const [pendingSince, setPendingSince] = useState<number | null>(() =>
    isPending ? Date.now() : null,
  );

  // Adjust state during render so the very first pending frame is already right.
  if (isPending && pendingSince === null) {
    // Deliberate: the moment this message became pending must be read now.
    // eslint-disable-next-line react-hooks/purity
    const current = Date.now();
    setPendingSince(current);
    setNow(current);
  } else if (!isPending && pendingSince !== null) {
    setPendingSince(null);
  }

  useEffect(() => {
    if (!isPending) return;
    const interval = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(interval);
  }, [isPending]);

  if (!isPending) return 0;

  const baseMs = (processingSeconds ?? 0) * 1000;

  let start: number;
  if (phaseStartedAt != null) {
    start = phaseStartedAt;
  } else if (baseMs > 0) {
    // Loaded from the server mid-run: processingSeconds was saved at updatedAt
    // and the agent has been working since then.
    const updated = updatedAt ? new Date(updatedAt).getTime() : NaN;
    start = Number.isNaN(updated) ? (pendingSince ?? now) : updated;
  } else {
    // First generation: count from message creation.
    const created = new Date(createdAt).getTime();
    start = Number.isNaN(created) ? (pendingSince ?? now) : created;
  }

  return baseMs + Math.max(0, now - start);
}

export function MessageBubble({
  applyToolUse,
  retrySendMessage,
  setShouldScroll,
  notSent,
  role,
  status: rawStatus,
  text,
  attachments,
  steps,
  createdAt,
  processingSeconds,
  phaseStartedAt,
  updatedAt,
  streamingReasoning,
  pendingSkeleton,
  showRunTime,
  id,
}: Message) {
  const status: Message["status"] =
    role === "assistant" &&
    rawStatus !== "approval_required" &&
    isStoppedPayload(text)
      ? "error"
      : rawStatus;
  const t = useTranslations("agentSteps");
  const locale = useLocale();
  const system_messages_t = useTranslations("systemMessages");

  const time = useMessageTime(createdAt);
  const [isStepsExtended, setIsStepsExtended] = useState(
    status === "pending",
  );
  // Open while the message is pending, close when it is done (adjusted while rendering, not in an effect)
  const [stepsStatus, setStepsStatus] = useState(status);
  if (status !== stepsStatus) {
    setStepsStatus(status);
    setIsStepsExtended(status === "pending");
  }
  // Bumped on every manual open so tool steps and groups remount collapsed.
  const [stepsResetKey, setStepsResetKey] = useState(0);
  steps = steps ? steps : [];
  /** Only show approval UI while the message requires decisions: every step that is still waiting for one. */
  const pendingApprovals =
    status === "approval_required"
      ? steps.flatMap((s) =>
          s.status === "awaiting_approval" &&
          s.approvalDetails?.status === "pending"
            ? [s.approvalDetails]
            : [],
        )
      : [];
  // The requests of one turn expire together.
  const approvalDetails = pendingApprovals.at(-1);

  const workingMs = useWorkingDuration(
    status,
    createdAt,
    processingSeconds,
    phaseStartedAt,
    updatedAt,
  );
  const workDuration = formatDuration(workingMs, t);
  const workedFor =
    processingSeconds != null && processingSeconds > 0
      ? formatDuration(processingSeconds * 1000, t)
      : "-";

  const stepItems = groupSteps(steps);

  // Step count is only shown once the work is finished (not while it runs).
  const stepCount = steps.filter(
    (s) => s.kind !== "reasoning" && s.kind !== "retracted_text",
  ).length;
  const workedLabel = [
    `${t("worked")} ${workedFor}`,
    stepCount > 0 ? t("steps", { count: stepCount }) : null,
  ]
    .filter(Boolean)
    .join(" · ");

  const [adaptedText, errorCode] = adaptText(text, status, system_messages_t);
  // Skeleton only while reconnecting to a running task (pendingSkeleton flag),
  // never on a normal send where optimistic pending has no steps yet.
  const isEmptyPending =
    Boolean(pendingSkeleton) &&
    status === "pending" &&
    !text &&
    steps.length === 0 &&
    !streamingReasoning;

  switch (role) {
    case "user":
      return <UserMessage attachments={attachments} text={text} time={time} status={status} retrySendMessage={retrySendMessage} id={id} notSent={notSent} setShouldScroll={setShouldScroll} />;

    case "assistant":
      return (
        <div className="flex flex-col gap-3 min-w-0">
          {showRunTime && (
            <div className="flex items-center gap-3 pt-1 text-caption text-foreground-muted">
              <span className="h-px flex-1 bg-border" />
              <span>
                {t("startedAt", { time: formatTaskDateTime(createdAt, locale) })}
              </span>
              <span className="h-px flex-1 bg-border" />
            </div>
          )}
          <div className="flex justify-start min-w-0">
            <div className={`
              py-3 rounded-t-[20px] rounded-br-[20px] rounded-bl-sm w-full flex flex-col gap-1 min-w-0
              ${status === "error" && errorCode !== "STOPPED_BY_USER" && errorCode !== "CLIENT_DISCONNECTED" && "border border-error pl-5"}
              ${status === "error" && (errorCode === "STOPPED_BY_USER" || errorCode === "CLIENT_DISCONNECTED") && "border border-border pl-5"}
            `}>
              <div className="flex flex-col gap-2">
                <div
                  className={`
                      flex flex-row items-center gap-2 w-fit text-foreground-muted
                      ${(steps.length > 0 && status !== "pending") && "hover:cursor-pointer hover:text-foreground-secondary"}
                  `}
                  onClick={() => {
                    if (status !== "pending") {
                      if (!isStepsExtended) setStepsResetKey((k) => k + 1);
                      setIsStepsExtended((prev) => !prev);
                    }
                  }}
                >
                  {status === "pending" ? (
                    <p className="text-caption">
                      {t("working")} {workDuration}
                    </p>
                  ) : status === "approval_required" ? (
                    <p className="text-caption">{t("awaiting")}</p>
                  ) : status === "cancelled" ? (
                    <p className="text-caption">{t("cancelled")}</p>
                  ) : (
                    <p className="text-caption">{workedLabel}</p>
                  )}
                  <ArrowIcon
                    className={`size-2 ${isStepsExtended && "rotate-90"} ${(steps.length === 0 || status === "pending") && "hidden"}`}
                  />
                </div>

                <div
                  aria-hidden={!isStepsExtended}
                  className={`
                      grid transition-[grid-template-rows,opacity] duration-300 ease-out
                      ${isStepsExtended ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"}
                  `}
                >
                <div className="flex min-h-0 flex-col relative overflow-hidden" key={stepsResetKey}>
                  {stepItems.map((item, index) => {
                  const isLast = index === stepItems.length - 1;
                  const nextItem = stepItems[index + 1];
                  const isNextReasoning =
                    nextItem?.type === "step" &&
                    nextItem.step.kind === "reasoning";

                  return item.type === "group" ? (
                    <StepGroup
                      key={`group-${item.steps[0]!.id}`}
                      steps={item.steps}
                      isLast={isLast}
                      isNextReasoning={isNextReasoning}
                    />
                  ) : (
                    <Step
                      key={item.step.id}
                      {...item.step}
                      isLast={isLast}
                      isNextReasoning={isNextReasoning}
                    />
                  );
                })}
                {streamingReasoning && (
                    // Marks the text block that is streaming right now: auto-scroll
                    // stops before its top edge leaves the screen.
                    <div data-stream-block>
                      <Step
                        id="streaming-reasoning"
                        kind="reasoning"
                        status="in_progress"
                        label={streamingReasoning}
                        isLast
                      />
                    </div>
                  )}
                </div>
                </div>
              </div>

              {isEmptyPending && (
                <div className="mt-2 flex flex-col gap-2 w-full max-w-[min(100%,28rem)]" aria-hidden>
                  {[0, 1, 2].map((item) => (
                    <div
                      key={item}
                      className={`relative h-3.5 overflow-hidden rounded-lg bg-surface ${
                        item === 0 ? "w-[88%]" : item === 1 ? "w-[72%]" : "w-[56%]"
                      }`}
                    >
                      <div className="absolute inset-0 animate-shimmer bg-linear-to-r from-transparent via-foreground/10 to-transparent" />
                    </div>
                  ))}
                </div>
              )}

              {(() => {
                const approvalExpired =
                  Boolean(approvalDetails?.approvalExpiresAt) &&
                  !approvalDetails?.appliedAt &&
                  new Date() > new Date(approvalDetails!.approvalExpiresAt);
                const hideGeneratedFiles =
                  status === "pending" ||
                  (status === "approval_required" && !approvalExpired);

                // Use the adapted text: an error is always rendered as a message,
                // even when the backend sent it with an empty payload.
                if (!adaptedText && !(attachments && attachments.length > 0)) {
                  return null;
                }
                // Still show text while pending; only suppress file chips
                if (hideGeneratedFiles && !adaptedText) return null;

                return (
                  <AssistantContent
                    text={adaptedText}
                    attachments={attachments}
                    streaming={status === "pending"}
                    hideGeneratedFiles={hideGeneratedFiles}
                  />
                );
              })()}

              {status === "completed" && (
                <div className="flex flex-row items-center">
                  <CopyButton content={stripFileTags(adaptedText)} />
                  <button className="p-2 rounded-lg hover:bg-elevated hover:cursor-pointer">
                    <LikeIcon className="text-foreground size-4" />
                  </button>
                  <button className="p-2 rounded-lg hover:bg-elevated hover:cursor-pointer">
                    <LikeIcon className="text-foreground size-4 scale-y-[-1]" />
                  </button>
                </div>
              )}

              {pendingApprovals.length > 0 && (
                <ApprovalCarousel
                  // A new set of requests starts with nothing decided.
                  key={pendingApprovals.map((a) => a.approvalId).join()}
                  approvals={pendingApprovals}
                  applyToolUse={applyToolUse}
                />
              )}
            </div>
          </div>
        </div>
      );
  }
}
