"use client";

import { useSyncExternalStore } from "react";
import { getServerTheme, getTheme, subscribeTheme } from "@/src/lib/theme";

/** The current theme. How it looks is driven by CSS (`light:` variant), this is for labels and ARIA state. */
export function useTheme() {
  return useSyncExternalStore(subscribeTheme, getTheme, getServerTheme);
}
