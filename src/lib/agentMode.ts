/**
 * How the agent treats potentially dangerous operations:
 * "manual" - every one of them is confirmed by the user (in the chat UI, or by voice in a call);
 * "auto" - the backend approves the less critical ones itself, the most dangerous still go to the user.
 */
export type AgentMode = "auto" | "manual";

const STORAGE_KEY = "agentMode";
const DEFAULT_MODE: AgentMode = "manual";
const listeners = new Set<() => void>();

/** The choice made on this page; the only copy when storage is blocked (private mode). */
let memory: AgentMode = DEFAULT_MODE;

/** Read at the moment a request is sent, so it is always the mode the user sees. */
export function getAgentMode(): AgentMode {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (stored === "auto" || stored === "manual") return stored;
  } catch {
    /* storage is blocked */
  }
  return memory;
}

export const getServerAgentMode = (): AgentMode => DEFAULT_MODE;

export function setAgentMode(mode: AgentMode) {
  memory = mode;
  try {
    localStorage.setItem(STORAGE_KEY, mode);
  } catch {
    /* the choice then lasts until the page is closed */
  }
  listeners.forEach((listener) => listener());
}

export function subscribeAgentMode(listener: () => void) {
  listeners.add(listener);
  // Another tab changed the mode
  window.addEventListener("storage", listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", listener);
  };
}
