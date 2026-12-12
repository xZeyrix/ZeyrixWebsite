"use client";

import { useSyncExternalStore } from "react";
import type { Message } from "../types/chat";
import { closePhase } from "../lib/workTime";

type Listener = () => void;

type StreamSession = {
  messages: Message[];
  controller: AbortController;
};

const sessions = new Map<string, StreamSession>();
const listeners = new Set<Listener>();

function emit() {
  listeners.forEach((listener) => listener());
}

export function subscribeChatStreams(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function isChatStreaming(chatId?: string | null): boolean {
  if (!chatId) return false;
  return sessions.has(chatId);
}

export function getStreamingChatIds(): string[] {
  return Array.from(sessions.keys());
}

let cachedStreamingIds: string[] = [];
let cachedStreamingSet: ReadonlySet<string> = new Set();

export function getStreamingChatIdsSnapshot(): ReadonlySet<string> {
  const ids = getStreamingChatIds();
  const same =
    ids.length === cachedStreamingIds.length &&
    ids.every((id, i) => id === cachedStreamingIds[i]);
  if (same) return cachedStreamingSet;

  cachedStreamingIds = ids;
  cachedStreamingSet = new Set(ids);
  return cachedStreamingSet;
}

export function getStreamMessages(chatId: string): Message[] | null {
  return sessions.get(chatId)?.messages ?? null;
}

export function getStreamController(
  chatId: string,
): AbortController | undefined {
  return sessions.get(chatId)?.controller;
}

export function startChatStream(
  chatId: string,
  messages: Message[],
  controller: AbortController,
) {
  sessions.set(chatId, { messages, controller });
  emit();
}

export function updateChatStreamMessages(
  chatId: string,
  updater: (prev: Message[]) => Message[],
) {
  const session = sessions.get(chatId);
  if (!session) return;

  session.messages = updater(session.messages);
  emit();
}

/**
 * A stream can end (cleanly or not) right after the agent asked for approval
 * but before the terminal `done` event is applied. The message is then still
 * `pending` with a step that is `awaiting_approval`, which renders as a tool
 * that never finishes, hides the approval card and makes callers re-subscribe
 * to a task that is only waiting for the user.
 *
 * If that is the case, settle the message as `approval_required`.
 * Returns true when the message was settled.
 */
export function settleAwaitingApproval(chatId: string): boolean {
  const live = getStreamMessages(chatId);
  if (!live) return false;
  const index = live.findLastIndex((m) => m.role === "assistant");
  if (index === -1) return false;

  const message = live[index]!;
  if (message.status !== "pending") return false;

  const awaiting = message.steps?.some(
    (step) =>
      step.status === "awaiting_approval" &&
      step.approvalDetails?.status === "pending",
  );
  if (!awaiting) return false;

  updateChatStreamMessages(chatId, (prev) =>
    prev.map((m, i) =>
      i === index
        ? {
            ...m,
            status: "approval_required" as const,
            streamingReasoning: undefined,
            pendingSkeleton: false,
            // The wait for the user is not work time: close the phase now.
            ...closePhase(m),
          }
        : m,
    ),
  );
  return true;
}

export function setChatStreamMessages(chatId: string, messages: Message[]) {
  const session = sessions.get(chatId);
  if (!session) return;

  session.messages = messages;
  emit();
}

const lastSnapshots = new Map<string, Message[]>();

export function setLastStreamSnapshot(chatId: string, messages: Message[]) {
  lastSnapshots.set(chatId, messages);
}

export function getLastStreamSnapshot(chatId: string): Message[] | null {
  return lastSnapshots.get(chatId) ?? null;
}

export function clearLastStreamSnapshot(chatId: string) {
  lastSnapshots.delete(chatId);
}

export function endChatStream(chatId: string) {
  const session = sessions.get(chatId);
  if (!session) return;

  setLastStreamSnapshot(chatId, session.messages);
  sessions.delete(chatId);
  emit();
}

export function abortChatStream(chatId: string) {
  const session = sessions.get(chatId);
  if (!session) return;
  session.controller.abort();
}

const EMPTY_STREAMING_SET: ReadonlySet<string> = new Set();

export function useStreamingChatIds(): ReadonlySet<string> {
  return useSyncExternalStore(
    subscribeChatStreams,
    getStreamingChatIdsSnapshot,
    () => EMPTY_STREAMING_SET,
  );
}

type TaskFlagListener = (chatId: string, running: boolean) => void;
const taskFlagListeners = new Set<TaskFlagListener>();

export function subscribeTaskRunningFlags(
  listener: TaskFlagListener,
): () => void {
  taskFlagListeners.add(listener);
  return () => {
    taskFlagListeners.delete(listener);
  };
}

export function notifyTaskRunning(chatId: string, running: boolean) {
  taskFlagListeners.forEach((listener) => listener(chatId, running));
}
