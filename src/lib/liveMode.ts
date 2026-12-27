/**
 * What Chloe can do in a voice call:
 * "agent" - she can hand tasks to the agent (search, files, actions);
 * "talk" - conversation only, no tools.
 */
export type LiveMode = "agent" | "talk";

const STORAGE_KEY = "liveMode";
const DEFAULT_MODE: LiveMode = "agent";
const listeners = new Set<() => void>();

/** The choice made on this page; the only copy when storage is blocked (private mode). */
let memory: LiveMode = DEFAULT_MODE;

/** Read at the moment a call starts, so it is always the mode the user sees. */
export function getLiveMode(): LiveMode {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (stored === "agent" || stored === "talk") {
      return stored;
    }
  } catch {
    /* storage is blocked */
  }
  return memory;
}

export const getServerLiveMode = (): LiveMode => DEFAULT_MODE;

export function setLiveMode(mode: LiveMode) {
  memory = mode;
  try {
    localStorage.setItem(STORAGE_KEY, mode);
  } catch {
    /* the choice then lasts until the page is closed */
  }
  listeners.forEach((listener) => listener());
}

export function subscribeLiveMode(listener: () => void) {
  listeners.add(listener);
  // Another tab changed the mode
  window.addEventListener("storage", listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", listener);
  };
}
