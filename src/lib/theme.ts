export type Theme = "light" | "dark";

const STORAGE_KEY = "theme";
const listeners = new Set<() => void>();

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

function commit(theme: Theme) {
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
