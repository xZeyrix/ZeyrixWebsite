"use client";

import { useSyncExternalStore } from "react";
import {
  getAgentMode,
  getServerAgentMode,
  subscribeAgentMode,
} from "@/src/lib/agentMode";

export function useAgentMode() {
  return useSyncExternalStore(
    subscribeAgentMode,
    getAgentMode,
    getServerAgentMode,
  );
}
