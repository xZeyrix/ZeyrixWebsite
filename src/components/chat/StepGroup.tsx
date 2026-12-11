"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import type { AgentStep } from "@/src/types/chat";
import { Step, ToolStepIcon } from "./AgentStep";
import { StepFrame } from "./StepFrame";

export type StepDisplayItem =
  | { type: "step"; step: AgentStep }
  | { type: "group"; steps: AgentStep[] };

const FAILED_STATUSES = ["error", "denied", "forbidden", "expired", "cancelled"];

function isGroupable(step: AgentStep) {
  return (
    step.kind === "tool_call" &&
    Boolean(step.toolName) &&
    step.status !== "awaiting_approval"
  );
}

/**
 * Consecutive calls of the same tool collapse into one group. Steps waiting for
 * approval stay separate so the approval flow keeps working on a single step.
 */
export function groupSteps(steps: AgentStep[]): StepDisplayItem[] {
  const items: StepDisplayItem[] = [];
  let run: AgentStep[] = [];

  const flush = () => {
    if (run.length === 1) items.push({ type: "step", step: run[0]! });
    else if (run.length > 1) items.push({ type: "group", steps: run });
    run = [];
  };

  for (const step of steps) {
    if (isGroupable(step) && run.length > 0 && run[0]!.toolName === step.toolName) {
      run.push(step);
      continue;
    }
    flush();
    if (isGroupable(step)) run = [step];
    else items.push({ type: "step", step });
  }
  flush();

  return items;
}

type StepGroupProps = {
  steps: AgentStep[];
  isLast?: boolean;
  isNextReasoning?: boolean;
};

export function StepGroup({ steps, isLast, isNextReasoning }: StepGroupProps) {
  const t = useTranslations("agentSteps");
  const [open, setOpen] = useState(false);

  const toolName = steps[0]!.toolName!;
  const running = steps.some((s) => s.status === "in_progress");
  const failed = steps.filter((s) => FAILED_STATUSES.includes(s.status)).length;

  const name = t.has(`group_name_${toolName}`)
    ? t(`group_name_${toolName}`)
    : toolName;
  const text = t("group_template", { name, count: steps.length });
  const label = failed > 0 ? `${text} · ${t("group_failed", { failed })}` : text;

  return (
    <StepFrame
      icon={<ToolStepIcon toolName={toolName} />}
      showLine={!isLast && !isNextReasoning}
      label={label}
      className={running ? "text-foreground-secondary" : "text-foreground-muted"}
      pulse={running}
      expandable
      open={open}
      onToggle={() => setOpen((prev) => !prev)}
    >
      <div className="border-l-2 border-border pl-3">
        {steps.map((step) => (
          <Step key={step.id} {...step} isLast isNextReasoning={false} />
        ))}
      </div>
    </StepFrame>
  );
}
