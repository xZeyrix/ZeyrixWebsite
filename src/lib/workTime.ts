import type { Message } from "../types/chat";

/**
 * "Work time" of an assistant message is the time the agent was actually
 * running. The time a message spends waiting for the user's approval must not
 * be counted, so work is tracked per run phase (a phase is one open stream:
 * the initial request, or the continuation after an approval decision).
 *
 * - `message.processingSeconds` - work accumulated by the finished phases.
 * - `message.phaseStartedAt`    - when the current phase started (client only).
 */

function validSeconds(value: unknown): number | undefined {
  return typeof value === "number" && Number.isFinite(value) && value > 0
    ? value
    : undefined;
}

/**
 * Close the current phase: add its work time to `processingSeconds`.
 *
 * `reportedSeconds` comes from the backend and is not trusted blindly - it may
 * be measured from the message creation and so include the time spent waiting
 * for an approval. The phase can never be longer than what we measured locally.
 */
export function closePhase(
  message: Pick<Message, "processingSeconds" | "phaseStartedAt">,
  reportedSeconds?: number,
): Pick<Message, "processingSeconds" | "phaseStartedAt"> {
  const base = message.processingSeconds ?? 0;
  const reported = validSeconds(reportedSeconds);
  const local =
    message.phaseStartedAt != null
      ? Math.max(0, (Date.now() - message.phaseStartedAt) / 1000)
      : undefined;

  const phase =
    local != null
      ? reported != null
        ? Math.min(reported, local)
        : local
      : (reported ?? 0);

  return { processingSeconds: base + phase, phaseStartedAt: undefined };
}

/** Work time so far, without counting any time spent waiting for approval. */
export function currentWorkSeconds(
  message: Pick<
    Message,
    "status" | "processingSeconds" | "phaseStartedAt" | "createdAt" | "updatedAt"
  >,
): number {
  const base = message.processingSeconds ?? 0;
  if (message.status !== "pending") return base;

  if (message.phaseStartedAt != null) {
    return base + Math.max(0, (Date.now() - message.phaseStartedAt) / 1000);
  }
  // Phase start is unknown (e.g. page reload): the server value was saved at
  // updatedAt and the agent kept working since then.
  if (base > 0) {
    const updated = message.updatedAt ? new Date(message.updatedAt).getTime() : NaN;
    return Number.isNaN(updated)
      ? base
      : base + Math.max(0, (Date.now() - updated) / 1000);
  }

  const created = new Date(message.createdAt).getTime();
  return Number.isNaN(created) ? 0 : Math.max(0, (Date.now() - created) / 1000);
}
