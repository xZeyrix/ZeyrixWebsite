"use client";

import { useEffect } from "react";
import { useLatest } from "./useLatest";

/**
 * Calls `onBack` when the page comes back from the back/forward cache: the user left for a provider and returned
 * without finishing, and the page is as it was at the moment of leaving.
 */
export function useBackFromRedirect(onBack: () => void) {
  const latest = useLatest(onBack);

  useEffect(() => {
    function handle(event: PageTransitionEvent) {
      if (event.persisted) latest.current();
    }
    window.addEventListener("pageshow", handle);
    return () => window.removeEventListener("pageshow", handle);
  }, [latest]);
}
