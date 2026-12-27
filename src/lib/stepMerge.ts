import type { AgentStep } from "../types/chat";

const NESTED_KEYS = ["approvalDetails", "toolDetails", "failedGeneration"] as const;

/**
 * Apply a stream update to a step without losing data.
 *
 * Updates often carry only part of a step. A field that is missing (undefined /
 * null) in the update keeps its previous value instead of being replaced by an
 * empty one; nested detail objects are merged field by field the same way.
 */
export function mergeStep(
  prev: AgentStep,
  next: Partial<AgentStep>,
): AgentStep {
  const merged: Record<string, unknown> = { ...prev };

  for (const [key, value] of Object.entries(next)) {
    if (value === undefined || value === null) continue;
    // An empty label never wipes a label we already have.
    if (key === "label" && value === "" && prev.label) continue;

    if (
      (NESTED_KEYS as readonly string[]).includes(key) &&
      typeof value === "object" &&
      typeof merged[key] === "object" &&
      merged[key] !== null
    ) {
      const nested: Record<string, unknown> = {
        ...(merged[key] as Record<string, unknown>),
      };
      for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
        if (v !== undefined) nested[k] = v;
      }
      merged[key] = nested;
      continue;
    }

    merged[key] = value;
  }

  return merged as unknown as AgentStep;
}

/** Authoritative list of steps (from `done`), keeping details we already had. */
export function mergeStepList(
  prev: AgentStep[] | undefined,
  next: AgentStep[],
): AgentStep[] {
  if (!prev?.length) return next;
  const byId = new Map(prev.map((s) => [s.id, s]));
  return next.map((step) => {
    const old = byId.get(step.id);
    return old ? mergeStep(old, step) : step;
  });
}

/**
 * Whether a `retracted_text` step withdraws the text the user is watching
 * stream right now. A replay after a reload carries the full text while nothing
 * is streaming locally, so it never matches and must not animate.
 */
export function isLiveRetraction(
  streamingText: string | undefined,
  label: string,
): boolean {
  const streaming = streamingText?.trim();
  if (!streaming) return false;
  const withdrawn = label.trim();
  return withdrawn === "" || withdrawn === streaming;
}
