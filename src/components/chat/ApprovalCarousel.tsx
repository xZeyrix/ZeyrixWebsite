"use client";

import ArrowIcon from "@/src/icons/arrowBasic.svg";

import { ApprovalDecision, ApprovalDetails } from "@/src/types/chat";
import { useState } from "react";
import { useTranslations } from "next-intl";
import { ApprovalCard } from "./ApprovalCard";

/**
 * The approvals a message waits for. A single one is sent as soon as it is
 * decided. Several are decided one by one, can be revisited, and are sent
 * together with the button under the cards.
 */
export function ApprovalCarousel({
  approvals,
  applyToolUse,
}: {
  approvals: ApprovalDetails[];
  applyToolUse: (decisions: ApprovalDecision[]) => Promise<void>;
}) {
  const t = useTranslations("toolApproval");
  const [index, setIndex] = useState(0);
  const [decisions, setDecisions] = useState<Record<string, ApprovalDecision>>(
    {},
  );
  const [submitting, setSubmitting] = useState(false);

  const total = approvals.length;
  const current = approvals[Math.min(index, total - 1)]!;
  const decided = approvals.filter((a) => decisions[a.approvalId]).length;
  const isExpired = approvals.some(
    (a) => new Date() > new Date(a.approvalExpiresAt),
  );

  async function send(list: ApprovalDecision[]) {
    if (submitting) return;
    setSubmitting(true);
    try {
      await applyToolUse(list);
    } finally {
      setSubmitting(false);
    }
  }

  function decide(decision: ApprovalDecision) {
    if (total === 1) {
      void send([decision]);
      return;
    }

    const next = { ...decisions, [decision.requestId]: decision };
    setDecisions(next);

    // Move on to the next action without a choice, wrapping around.
    for (let step = 1; step < total; step++) {
      const candidate = (index + step) % total;
      if (!next[approvals[candidate]!.approvalId]) {
        setIndex(candidate);
        return;
      }
    }
  }

  const card = (
    <ApprovalCard
      key={current.approvalId}
      approvalDetails={current}
      decision={decisions[current.approvalId]}
      submitting={submitting}
      onDecide={decide}
    />
  );

  if (total === 1) return card;

  const arrowClass =
    "rounded-lg border border-border p-2 hover:cursor-pointer hover:bg-elevated disabled:opacity-40 disabled:cursor-not-allowed";

  return (
    <div
      className="flex flex-col gap-3"
      role="group"
      aria-roledescription="carousel"
    >
      <div className="flex items-center gap-3 w-[90%] min-w-50">
        <button
          type="button"
          className={arrowClass}
          aria-label={t("previous")}
          disabled={index === 0}
          onClick={() => setIndex(index - 1)}
        >
          <ArrowIcon className="size-2 -rotate-90 text-foreground" />
        </button>

        <div className="flex flex-1 items-center justify-center gap-2">
          {approvals.map((approval, i) => {
            const decision = decisions[approval.approvalId];
            return (
              <button
                key={approval.approvalId}
                type="button"
                aria-label={t("position", { current: i + 1, total })}
                aria-current={i === index}
                onClick={() => setIndex(i)}
                className={`h-2.5 rounded-full transition-all hover:cursor-pointer ${
                  i === index ? "w-6" : "w-2.5"
                } ${
                  !decision
                    ? "bg-border"
                    : decision.action === "confirm"
                      ? "bg-success"
                      : "bg-error"
                }`}
              />
            );
          })}
        </div>

        <button
          type="button"
          className={arrowClass}
          aria-label={t("next")}
          disabled={index === total - 1}
          onClick={() => setIndex(index + 1)}
        >
          <ArrowIcon className="size-2 rotate-90 text-foreground" />
        </button>
      </div>

      <p className="text-caption text-foreground-muted" aria-live="polite">
        {t("position", { current: index + 1, total })}
        {" · "}
        {!decisions[current.approvalId]
          ? t("choiceNone")
          : decisions[current.approvalId]!.action === "confirm"
            ? t("choiceConfirm")
            : t("choiceReject")}
      </p>

      {card}

      {!isExpired && (
        <button
          type="button"
          disabled={submitting || decided < total}
          onClick={() =>
            void send(approvals.map((a) => decisions[a.approvalId]!))
          }
          className="self-start rounded-lg bg-primary px-4 py-2 text-on-primary hover:bg-primary-hover hover:cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {t("submitAll", { decided, total })}
        </button>
      )}
    </div>
  );
}
