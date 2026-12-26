export type Theme = "light" | "dark";

const STORAGE_KEY = "theme";
const listeners = new Set<() => void>();
// The choice made on this page, for when storage is blocked.
let chosen: Theme | null = null;

/** The theme lives in <html data-theme>: the inline script in app/layout.tsx sets it before the first paint. */
function read(): Theme {
  return document.documentElement.dataset.theme === "light" ? "light" : "dark";
}

export function subscribeTheme(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export const getTheme = read;

/** Before hydration the server cannot know the theme; the DOM (already correct) wins once React takes over. */
export const getServerTheme = (): Theme => "dark";

export type ThemeChangeOptions = {
  /**
   * Where the "wave" starts (viewport coordinates, usually the centre of the button).
   * Without it the page changes with a short cross-fade instead.
   */
  origin?: { x: number; y: number };
};

/** The theme the page should have: the saved choice, otherwise the one of the system. */
function preferred(): Theme {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (stored === "light" || stored === "dark") return stored;
  } catch {
    // Storage can be blocked.
  }
  return chosen ?? (window.matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark");
}

/**
 * Keeps <html data-theme> in step with `preferred`. React removes every attribute of <html> when it mounts it again
 * (which leaves the dark default), a page restored from the back/forward cache has the theme it was left with, and
 * another tab can change the choice.
 */
export function keepTheme() {
  const root = document.documentElement;
  const system = window.matchMedia("(prefers-color-scheme: light)");

  function restore() {
    const theme = preferred();
    if (root.dataset.theme === theme) return;
    root.dataset.theme = theme;
    listeners.forEach((listener) => listener());
  }

  const observer = new MutationObserver(restore);
  observer.observe(root, { attributeFilter: ["data-theme"] });
  window.addEventListener("storage", restore);
  window.addEventListener("pageshow", restore);
  system.addEventListener("change", restore);
  restore();

  return () => {
    observer.disconnect();
    window.removeEventListener("storage", restore);
    window.removeEventListener("pageshow", restore);
    system.removeEventListener("change", restore);
  };
}

function commit(theme: Theme) {
  chosen = theme;
  document.documentElement.dataset.theme = theme;
  try {
    localStorage.setItem(STORAGE_KEY, theme);
  } catch {
    // Storage can be blocked (private mode); the theme then lasts until the page is closed.
  }
  listeners.forEach((listener) => listener());
}

let finishing: ReturnType<typeof setTimeout> | undefined;

/**
 * Switches the theme. The DOM is changed synchronously inside a View Transition, so the browser
 * can animate between the old and the new page; the styling reacts to CSS variables only, no React render is needed.
 */
export function setTheme(theme: Theme, { origin }: ThemeChangeOptions = {}) {
  const root = document.documentElement;
  if (read() === theme) return;

  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (reduceMotion) {
    commit(theme);
    return;
  }

  if (typeof document.startViewTransition !== "function") {
    // No View Transitions (older browsers): let the colours ease for a moment.
    root.dataset.themeTransition = "soft";
    commit(theme);
    clearTimeout(finishing);
    finishing = setTimeout(() => delete root.dataset.themeTransition, 350);
    return;
  }

  if (origin) {
    // The circle has to reach the farthest corner of the viewport.
    const radius = Math.hypot(
      Math.max(origin.x, window.innerWidth - origin.x),
      Math.max(origin.y, window.innerHeight - origin.y),
    );
    root.style.setProperty("--wave-x", `${origin.x}px`);
    root.style.setProperty("--wave-y", `${origin.y}px`);
    root.style.setProperty("--wave-r", `${Math.ceil(radius)}px`);
    root.dataset.themeTransition = "wave";
  } else {
    root.dataset.themeTransition = "fade";
  }

  const transition = document.startViewTransition(() => commit(theme));
  transition.finished.finally(() => {
    delete root.dataset.themeTransition;
    root.style.removeProperty("--wave-x");
    root.style.removeProperty("--wave-y");
    root.style.removeProperty("--wave-r");
  });
}
