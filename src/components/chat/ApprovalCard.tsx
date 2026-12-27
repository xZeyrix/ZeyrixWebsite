"use client";

import WarningIcon from "@/src/icons/warning.svg";
import ArrowIcon from "@/src/icons/arrowBasic.svg";
import ConfirmedIcon from "@/src/icons/check.svg";
import CloseIcon from "@/src/icons/close.svg";
import ExpiredIcon from "@/src/icons/time.svg";

import { ApprovalDecision, ApprovalDetails } from "@/src/types/chat";
import { useState } from "react";
import { motion, AnimatePresence } from "motion/react";
import { useTranslations, useLocale } from "next-intl";
import { formatDistanceToNow } from "date-fns";
import { getDateFnsLocale } from "@/src/lib/date-fns-locale";

function timeAgo(date: Date, locale: string) {
  const dfLocale = getDateFnsLocale(locale);

  return formatDistanceToNow(date, {
    addSuffix: true,
    locale: dfLocale,
  });
}

export function ApprovalCard({
  approvalDetails,
  decision,
  submitting,
  onDecide,
}: {
  approvalDetails: ApprovalDetails;
  /** The choice made and not sent yet (one of several approvals). */
  decision?: ApprovalDecision;
  submitting: boolean;
  onDecide: (decision: ApprovalDecision) => void;
}) {
  const t = useTranslations("toolApproval");
  const locale = useLocale();
  const [isParamsDisplay, setIsParamsDisplay] = useState(false);
  const [feedbackOpen, setFeedbackOpen] = useState(false);
  const [feedback, setFeedback] = useState(decision?.feedback ?? "");

  const {
    actionSummary,
    approvalExpiresAt,
    approvalId,
    affectRows,
    paramsPreview,
    reversible,
    riskLevel,
    toolName,
    status,
    appliedAt,
  } = approvalDetails;

  const isExpired = new Date() > new Date(approvalExpiresAt) && !appliedAt;
  const isActive = status === "pending" && !isExpired;

  function runAction(action: "confirm" | "reject", feedbackText?: string) {
    if (submitting) return;
    setFeedbackOpen(false);
    onDecide({ requestId: approvalId, action, feedback: feedbackText });
  }

  const chosen = !decision
    ? null
    : decision.action === "confirm"
      ? "confirm"
      : decision.feedback
        ? "feedback"
        : "reject";
  const chosenRing = "ring-2 ring-primary ring-offset-2 ring-offset-elevated";

  return (
    <div className="flex justify-start">
      <div
        className={`
                px-4 py-3 rounded-t-[20px] rounded-br-[20px] rounded-bl-sm w-[90%] min-w-50 bg-elevated flex flex-col
                border ${
                  !isActive
                    ? "border-border"
                    : riskLevel === "low"
                      ? "border-info"
                      : riskLevel === "medium"
                        ? "border-warning"
                        : riskLevel === "high"
                          ? "border-error"
                          : "border-error"
                }
                ${!isActive && "opacity-70"}
            `}
      >
        <div className="flex flex-row border-b border-border items-center justify-between pb-3">
          <p className="text-label">{t("title")}</p>
          <div
            className={`
                        rounded-full px-3 py-0.5
                        ${
                          !isActive
                            ? "bg-border"
                            : riskLevel === "low"
                              ? "bg-info/80"
                              : riskLevel === "medium"
                                ? "bg-warning/80"
                                : riskLevel === "high"
                                  ? "bg-error/80"
                                  : "bg-error"
                        }
                    `}
          >
            <p>
              {t.has(`risk_${riskLevel}`) ? t(`risk_${riskLevel}`) : riskLevel}
            </p>
          </div>
        </div>

        <div className="flex flex-col gap-1 mt-7">
          {/* Texts live in the messages as tool_<name>_title / _description;
              a tool without them falls back to what the backend sent. */}
          <h3 className="text-h3 text-foreground">
            {t.has(`tool_${toolName}_title`)
              ? t(`tool_${toolName}_title`)
              : toolName}
          </h3>
          <p className="text-body text-foreground-secondary">
            {t.has(`tool_${toolName}_description`)
              ? t(`tool_${toolName}_description`)
              : actionSummary}
          </p>
          {affectRows > 0 && (
            <p className="text-caption text-foreground-muted">
              {t("affectedRows", { rows: affectRows })}
            </p>
          )}

          {!reversible && (
            <div className="flex flex-row gap-1 items-center">
              <WarningIcon className="text-error size-3" />
              <p className="text-error text-caption">{t("irreversible")}</p>
            </div>
          )}
        </div>

        {isActive ? (
          <>
            <div className="flex justify-between flex-col gap-4 mt-7">
              <div className="flex flex-col gap-3 sm:flex-row w-full">
                <button
                  type="button"
                  disabled={submitting}
                  aria-pressed={chosen === "confirm"}
                  className={`
                                    bg-primary text-on-primary rounded-lg px-3 py-2
                                    hover:cursor-pointer hover:bg-primary-hover
                                    disabled:opacity-50 disabled:cursor-not-allowed
                                    ${chosen === "confirm" ? chosenRing : ""}
                                `}
                  onClick={() => runAction("confirm")}
                >
                  {t("continue")}
                </button>
                <button
                  type="button"
                  disabled={submitting}
                  aria-pressed={chosen === "reject"}
                  className={`
                                    text-foreground-secondary border border-border rounded-lg px-3 py-2
                                    hover:cursor-pointer hover:bg-surface/30
                                    disabled:opacity-50 disabled:cursor-not-allowed
                                    ${chosen === "reject" ? chosenRing : ""}
                                `}
                  onClick={() => runAction("reject")}
                >
                  {t("decline")}
                </button>
                <button
                  type="button"
                  disabled={submitting}
                  aria-pressed={chosen === "feedback"}
                  className={`
                                    text-foreground-secondary border border-border rounded-lg px-3 py-2
                                    hover:cursor-pointer hover:bg-surface/30
                                    disabled:opacity-50 disabled:cursor-not-allowed
                                    ${chosen === "feedback" ? chosenRing : ""}
                                `}
                  onClick={() => setFeedbackOpen((v) => !v)}
                >
                  {t("declineWithFeedback")}
                </button>
              </div>

              <AnimatePresence initial={false}>
                {feedbackOpen && (
                  <motion.div
                    key="feedback"
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: "auto", opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    transition={{ duration: 0.2 }}
                    className="overflow-hidden w-full"
                  >
                    <div className="flex flex-col gap-2 rounded-xl border border-border bg-background p-3">
                      <p className="text-caption text-foreground-muted">
                        {t("feedbackHint")}
                      </p>
                      <textarea
                        value={feedback}
                        onChange={(e) =>
                          setFeedback(e.target.value.slice(0, 500))
                        }
                        maxLength={500}
                        rows={3}
                        placeholder={t("feedbackPlaceholder")}
                        className="w-full resize-none rounded-lg border border-border bg-surface px-3 py-2 text-body-sm text-foreground outline-none placeholder:text-foreground-muted focus:border-primary"
                      />
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-caption text-foreground-muted tabular-nums">
                          {feedback.length}/500
                        </span>
                        <div className="flex gap-2">
                          <button
                            type="button"
                            className="rounded-lg px-3 py-1.5 text-body-sm text-foreground-muted hover:bg-elevated hover:cursor-pointer"
                            onClick={() => {
                              setFeedbackOpen(false);
                              setFeedback("");
                            }}
                          >
                            {t("cancelFeedback")}
                          </button>
                          <button
                            type="button"
                            disabled={submitting || !feedback.trim()}
                            className="rounded-lg bg-primary px-3 py-1.5 text-body-sm text-on-primary hover:bg-primary-hover hover:cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                            onClick={() =>
                              runAction("reject", feedback.trim())
                            }
                          >
                            {t("sendFeedback")}
                          </button>
                        </div>
                      </div>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>

              <button
                type="button"
                className="
                                text-label text-primary flex flex-row items-center gap-2 px-3 py-2 self-start
                                hover:cursor-pointer hover:underline
                            "
                onClick={() => setIsParamsDisplay((prev) => !prev)}
              >
                <p>{t("details")}</p>
                <ArrowIcon
                  className={`size-2 transition-transform duration-200 ${
                    isParamsDisplay ? "rotate-180" : "rotate-90"
                  }`}
                />
              </button>
            </div>

            <AnimatePresence initial={false}>
              {isParamsDisplay && (
                <motion.div
                  key="params"
                  initial={{ height: 0, opacity: 0 }}
                  animate={{ height: "auto", opacity: 1 }}
                  exit={{ height: 0, opacity: 0 }}
                  transition={{
                    duration: 0.25,
                    ease: [0.4, 0, 0.2, 1],
                  }}
                  className="overflow-hidden"
                >
                  <div className="bg-background rounded-md p-3 text-caption font-mono mt-3">
                    <pre className="whitespace-pre-wrap break-all m-0">
                      {typeof paramsPreview === "string"
                        ? paramsPreview
                        : JSON.stringify(paramsPreview, null, 2)}
                    </pre>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </>
        ) : isExpired ? (
          <div className="mt-7 flex flex-row gap-2 items-center">
            <ExpiredIcon className="text-error size-4" />
            <p className="text-body text-error">
              {t("expired")} {timeAgo(new Date(approvalExpiresAt), locale)}
            </p>
          </div>
        ) : status === "rejected" ? (
          <div className="mt-7 flex flex-row gap-2 items-center">
            <CloseIcon className="text-error size-4" />
            <p className="text-body text-error">
              {t("cancelled")}{" "}
              {appliedAt ? timeAgo(new Date(appliedAt), locale) : ""}
            </p>
          </div>
        ) : status === "approved" ? (
          <div className="mt-7 flex flex-row gap-2 items-center">
            <ConfirmedIcon className="text-success size-4" />
            <p className="text-body text-success">
              {t("confirmed")}{" "}
              {appliedAt ? timeAgo(new Date(appliedAt), locale) : ""}
            </p>
          </div>
        ) : status === "executed" ? (
          <div className="mt-7 flex flex-row gap-2 items-center">
            <ConfirmedIcon className="text-success size-4" />
            <p className="text-body text-success">
              {t("executed")}{" "}
              {appliedAt ? timeAgo(new Date(appliedAt), locale) : ""}
            </p>
          </div>
        ) : (
          <div className="mt-7 flex flex-row gap-2 items-center">
            <WarningIcon className="text-error size-4" />
            <p className="text-body text-error">
              {t("failed")}{" "}
              {appliedAt ? timeAgo(new Date(appliedAt), locale) : ""}
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
