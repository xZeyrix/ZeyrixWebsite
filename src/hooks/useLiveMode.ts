"use client";

import { useSyncExternalStore } from "react";
import {
  getServerLiveMode,
  getLiveMode,
  subscribeLiveMode,
} from "@/src/lib/liveMode";

export function useLiveMode() {
  return useSyncExternalStore(
    subscribeLiveMode,
    getLiveMode,
    getServerLiveMode,
  );
}
