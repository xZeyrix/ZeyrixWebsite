"use client";

import { useSyncExternalStore } from "react";
import {
  getServerWorkMode,
  getWorkMode,
  subscribeWorkMode,
} from "@/src/lib/workMode";

export function useWorkMode() {
  return useSyncExternalStore(
    subscribeWorkMode,
    getWorkMode,
    getServerWorkMode,
  );
}
