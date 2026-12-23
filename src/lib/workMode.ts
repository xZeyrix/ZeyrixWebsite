/**
 * How much a request may spend (the backend decides what exactly it changes):
 * "economy" - cheaper models and less reasoning;
 * "standard" - chosen to fit the request;
 * "max" - the strongest models and deeper reasoning.
 */
export type WorkMode = "economy" | "standard" | "max";

const STORAGE_KEY = "workMode";
const DEFAULT_MODE: WorkMode = "standard";
const listeners = new Set<() => void>();

/** The choice made on this page; the only copy when storage is blocked (private mode). */
let memory: WorkMode = DEFAULT_MODE;

/** Read at the moment a request is sent, so it is always the mode the user sees. */
export function getWorkMode(): WorkMode {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (stored === "economy" || stored === "standard" || stored === "max") {
      return stored;
    }
  } catch {
    /* storage is blocked */
  }
  return memory;
}

export const getServerWorkMode = (): WorkMode => DEFAULT_MODE;

export function setWorkMode(mode: WorkMode) {
  memory = mode;
  try {
    localStorage.setItem(STORAGE_KEY, mode);
  } catch {
    /* the choice then lasts until the page is closed */
  }
  listeners.forEach((listener) => listener());
}

export function subscribeWorkMode(listener: () => void) {
  listeners.add(listener);
  // Another tab changed the mode
  window.addEventListener("storage", listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", listener);
  };
}
