"use client";

import { useState, useEffect, useLayoutEffect, useCallback, useRef, Dispatch, SetStateAction, useSyncExternalStore } from "react";
import {
  Message,
  Attachment,
  StreamEvent,
  AgentStep,
  GeneratedFile,
  ConversationKind,
  LiveSessionObject,
  LiveSessionStatus,
  LiveSessionTranscription,
  TimelineItem,
  ApprovalDecision,
} from "../types/chat";
import { useLocale } from "next-intl";
import { useLatest } from "./useLatest";
import { useConnection } from "../components/auth/ConnectionContext";
import { apiFetch } from "../lib/api";
import { getAgentMode } from "../lib/agentMode";
import { getWorkMode } from "@/src/lib/workMode";
import { AccessInfoModalStatus, accessModalFor, accessModalFromStreamError } from "../components/modals/accessInfo";
import type { LiveCallEndedInfo } from "./useLiveCall";
import { cacheGeneratedFileIds } from "../lib/FileCache";
import { isLiveRetraction, mergeStep, mergeStepList } from "../lib/stepMerge";
import { closePhase, currentWorkSeconds } from "../lib/workTime";
import { normalizeErrorText } from "../lib/streamError";
import {
  endChatStream,
  clearLastStreamSnapshot,
  getLastStreamSnapshot,
  getStreamMessages,
  isChatStreaming,
  notifyTaskRunning,
  settleAwaitingApproval,
  startChatStream,
  subscribeChatStreams,
  updateChatStreamMessages,
} from "./chatStreamStore";

const optimisticMessagesByChatId = new Map<string, Message[]>();
const CONNECT_TIMEOUT_MS = 30_000;

/**
 * Delays before each attempt to fetch the finished live call. After the socket
 * closes the backend needs a moment to finalize the session and update it in
 * the database, so the first request waits and an attempt only counts once the
 * session is no longer "active".
 */
const LIVE_SYNC_DELAYS_MS = [2500, 1500, 2500, 4000];

/** Resolves after `ms`, or immediately when `signal` aborts. */
function sleep(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve) => {
    if (signal.aborted) return resolve();
    const onAbort = () => {
      clearTimeout(timer);
      resolve();
    };
    const timer = setTimeout(() => {
      signal.removeEventListener("abort", onAbort);
      resolve();
    }, ms);
    signal.addEventListener("abort", onAbort, { once: true });
  });
}

function getOptimisticMessages(chatId?: string) {
  if (!chatId) return [];

  return optimisticMessagesByChatId.get(chatId) ?? [];
}

function setOptimisticMessages(chatId: string, messages: Message[]) {
  optimisticMessagesByChatId.set(chatId, messages);
}

function clearOptimisticMessages(chatId?: string) {
  if (!chatId) return;

  optimisticMessagesByChatId.delete(chatId);
}

function isAbortError(err: unknown): boolean {
  return (
    (err instanceof DOMException && err.name === "AbortError") ||
    (err instanceof Error && err.name === "AbortError")
  );
}

const CONNECT_TIMEOUT_REASON = "connect-timeout";

function isConnectTimeoutError(err: unknown): boolean {
  if (!isAbortError(err)) return false;
  const reason =
    err instanceof DOMException
      ? err.message
      : err instanceof Error
        ? err.message
        : "";
  return reason === CONNECT_TIMEOUT_REASON || reason.includes("connect-timeout");
}

function parseApiError(err: unknown): {
  code?: string;
  message: string;
  detail?: string;
} {
  if (!(err instanceof Error)) {
    return { message: "Unknown error" };
  }

  if (isConnectTimeoutError(err)) {
    return {
      code: "NETWORK_ERROR",
      message: "Connection timed out. Check your network and try again.",
    };
  }

  try {
    const data = JSON.parse(err.message) as {
      code?: string;
      message?: string;
      detail?: string;
    };
    return {
      code: data.code,
      message: data.message || err.message,
      detail: data.detail,
    };
  } catch {
    return { code: "NETWORK_ERROR", message: err.message };
  }
}

function generatedFileToAttachment(file: GeneratedFile): Attachment {
  return {
    fileId: file.id,
    filename: file.filename,
    mimeType: file.mimeType,
    size: file.sizeBytes,
    generated: true,
  };
}

function normalizeAttachment(attachment: Attachment & { sizeBytes?: number }) {
  const rawSize = attachment.sizeBytes ?? attachment.size;
  const size = typeof rawSize === "number"
    ? rawSize
    : Number.parseFloat(String(rawSize)) * (String(rawSize).includes("MB") ? 1024 * 1024 : 1);

  return { ...attachment, size: Number.isFinite(size) ? size : 0 };
}

function normalizeMessage(message: Message & {
  generatedFiles?: GeneratedFile[];
  generatedImages?: GeneratedFile[];
  generated_files?: GeneratedFile[];
  generated_images?: GeneratedFile[];
}): Message {
  const generatedFiles =
    message.generatedFiles ??
    message.generatedImages ??
    message.generated_files ??
    message.generated_images ??
    [];
  return {
    ...message,
    kind: "message",
    updatedAt:
      message.updatedAt ?? (message as { updated_at?: string }).updated_at,
    attachments: [
      ...(message.attachments ?? []).map((att) => {
        const normalized = normalizeAttachment(att);
        const isGenerated = Boolean(
          att.generated ??
            (att as { is_generated?: boolean }).is_generated ??
            (att as { source?: string }).source === "generated",
        );
        return isGenerated ? { ...normalized, generated: true } : normalized;
      }),
      ...generatedFiles.map(generatedFileToAttachment),
    ],
  };
}

function normalizeLiveSession(raw: Record<string, unknown>): LiveSessionObject {
  const conversationRaw = Array.isArray(raw.conversation) ? raw.conversation : [];
  const transcriptionRaw = Array.isArray(raw.transcription)
    ? raw.transcription
    : Array.isArray((raw as { transcriptions?: unknown }).transcriptions)
      ? ((raw as { transcriptions: unknown[] }).transcriptions)
      : [];

  const durationRaw =
    raw.durationSeconds ??
    raw.duration_seconds ??
    (raw as { duration?: unknown }).duration ??
    0;

  const createdAt = String(
    raw.createdAt ?? raw.created_at ?? new Date().toISOString(),
  );

  const statusRaw = String(raw.status ?? "ended").toLowerCase();
  const status = (
    ["active", "ended", "error", "interrupted", "cancelled"].includes(statusRaw)
      ? statusRaw
      : "ended"
  ) as LiveSessionStatus;

  return {
    id: String(raw.id),
    kind: "live_session",
    status,
    conversation: conversationRaw.map((m) =>
      normalizeMessage(m as Message & { generatedFiles?: GeneratedFile[] }),
    ),
    transcription: transcriptionRaw.map((t): LiveSessionTranscription => {
      const row = t as Record<string, unknown>;
      const role = String(row.role ?? "user").toLowerCase() === "agent"
        ? "agent"
        : "user";
      return { role, text: String(row.text ?? "") };
    }),
    durationSeconds:
      typeof durationRaw === "number"
        ? durationRaw
        : Number.parseFloat(String(durationRaw)) || 0,
    createdAt,
  };
}

/** Parse ConversationObjectUnion list from GET .../objects */
export function normalizeConversationObjects(data: unknown): {
  messages: Message[];
  liveSessions: LiveSessionObject[];
  timeline: TimelineItem[];
} {
  const list = Array.isArray(data) ? data : [];
  const messages: Message[] = [];
  const liveSessions: LiveSessionObject[] = [];
  const timeline: TimelineItem[] = [];

  for (const item of list) {
    if (!item || typeof item !== "object") continue;
    const row = item as Record<string, unknown>;
    const kind = String(row.kind ?? "message").toLowerCase();

    if (kind === "live_session") {
      const session = normalizeLiveSession(row);
      liveSessions.push(session);
      timeline.push(session);
    } else {
      const msg = normalizeMessage(row as Message & { generatedFiles?: GeneratedFile[] });
      messages.push(msg);
      timeline.push(msg);
    }
  }

  return { messages, liveSessions, timeline };
}

function mergeTimeline(
  liveSessions: LiveSessionObject[],
  messages: Message[],
): TimelineItem[] {
  const items: TimelineItem[] = [
    ...liveSessions,
    ...messages.map((m) => ({ ...m, kind: "message" as const })),
  ];
  items.sort(
    (a, b) =>
      new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime(),
  );
  return items;
}

export function useChat(setModalState: Dispatch<SetStateAction<AccessInfoModalStatus | null>>, chatId?: string, kind: ConversationKind = "chat") {
  const [messages, setMessages] = useState<Message[]>(() => {
    if (chatId) {
      const live = getStreamMessages(chatId);
      if (live) return live;
    }
    return getOptimisticMessages(chatId);
  });
  const [liveSessions, setLiveSessions] = useState<LiveSessionObject[]>([]);
  const [loading, setLoading] = useState(() => {
    if (!chatId) return false;
    return !isChatStreaming(chatId);
  });
  const [error, setError] = useState<string | null>(null);
  const previousChatIdRef = useRef<string | undefined>(chatId);
  const messagesRef = useLatest(messages);
  const [shouldMessagesLoad, setShouldMessagesLoad] = useState(false);

  const timeline = mergeTimeline(liveSessions, messages);

  const locale = useLocale();
  const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone;

  const { state } = useConnection();

  const sending = useSyncExternalStore(
    subscribeChatStreams,
    () => isChatStreaming(chatId),
    () => false,
  );

  useEffect(() => {
    if (!chatId) return;

    return subscribeChatStreams(() => {
      const live = getStreamMessages(chatId);
      if (live) {
        setMessages(live);
        setLoading(false);
        return;
      }

      const snapshot = getLastStreamSnapshot(chatId);
      if (snapshot) {
        setMessages(snapshot);
        setLoading(false);
        clearLastStreamSnapshot(chatId);
      }
    });
  }, [chatId]);

  useLayoutEffect(() => {
    const previousChatId = previousChatIdRef.current;
    if (previousChatId === chatId) return;

    previousChatIdRef.current = chatId;
    setError(null);

    if (!chatId) {
      // The previous chat must be gone before the next paint, which is why this runs in a layout effect.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setMessages([]);
      setLiveSessions([]);
      setLoading(false);
      return;
    }

    setLiveSessions([]);

    const live = getStreamMessages(chatId);
    if (live) {
      setMessages(live);
      setLoading(false);
      return;
    }

    const optimistic = getOptimisticMessages(chatId);
    setMessages(optimistic);
    setLoading(optimistic.length === 0);
  }, [chatId]);

  useEffect(() => {
    let cancelled = false;

    if (state !== "ready") {
      return;
    }

    async function loadMessages() {
      if (!chatId) {
        setMessages([]);
        setLoading(false);
        return;
      }

      if (isChatStreaming(chatId)) {
        const live = getStreamMessages(chatId);
        if (live) setMessages(live);
        setLoading(false);
        return;
      }

      const snapshot = getLastStreamSnapshot(chatId);
      if (snapshot) {
        setMessages(snapshot);
        setLoading(false);
        clearLastStreamSnapshot(chatId);
      }

      setLoading(!snapshot);
      setError(null);

      try {
        const objectsSegment = kind === "task" ? "tasks" : "chats";
        const res = await apiFetch(
          `/api/conversations/${objectsSegment}/${chatId}/objects`,
          {
            credentials: "include",
          },
        );

        if (!res.ok) throw new Error(`Backend вернул ${res.status}`);
        const raw = await res.json();
        const { messages: data, liveSessions: sessions } =
          normalizeConversationObjects(raw);

        if (!cancelled) {
          setLiveSessions(sessions);

          if (isChatStreaming(chatId)) {
            const live = getStreamMessages(chatId);
            if (live) setMessages(live);
            setLoading(false);
            return;
          }

          if (data.length > 0 || sessions.length > 0) {
            clearOptimisticMessages(chatId);
            // Не затираем более «живой» snapshot стрима устаревшим pending с API
            const hasPendingOnly =
              data.some(
                (m) => m.role === "assistant" && m.status === "pending",
              ) &&
              snapshot &&
              snapshot.some(
                (m) =>
                  m.role === "assistant" &&
                  m.status !== "pending" &&
                  m.status !== "approval_required",
              );
            if (!hasPendingOnly) {
              setMessages(data);
            }
          } else if (!snapshot) {
            setMessages(getOptimisticMessages(chatId));
          }
        }
      } catch (err) {
        if (!cancelled) {
          setError(
            err instanceof Error
              ? err.message
              : "Failed to load messages",
          );
        }
      } finally {
        if (!cancelled) setLoading(false);
        if (shouldMessagesLoad) setShouldMessagesLoad(false);
      }
    }

    loadMessages();

    return () => {
      cancelled = true;
    };
  }, [chatId, kind, state, shouldMessagesLoad]);

  const chatIdRef = useRef(chatId);
  const liveSessionsRef = useRef(liveSessions);
  useEffect(() => {
    chatIdRef.current = chatId;
    liveSessionsRef.current = liveSessions;
  }, [chatId, liveSessions]);
  const liveSyncAbortRef = useRef<AbortController | null>(null);

  // A running sync must not outlive the chat it was started for
  useEffect(() => {
    return () => {
      liveSyncAbortRef.current?.abort();
      liveSyncAbortRef.current = null;
    };
  }, [chatId]);

  /**
   * A live call just ended: show its card immediately (loading, not expandable),
   * then re-request the conversation objects to get the real session state
   * (transcript, agent work) and make the card interactive.
   */
  const onLiveCallEnded = useCallback(
    (info: LiveCallEndedInfo) => {
      if (!chatId || info.chatId !== chatId) return;

      // A newer call supersedes an unfinished sync of an earlier one
      liveSyncAbortRef.current?.abort();
      const controller = new AbortController();
      liveSyncAbortRef.current = controller;
      const { signal } = controller;

      // Sessions the server already had: whatever is new afterwards is this call
      const knownIds = new Set(
        liveSessionsRef.current.filter((s) => !s.pending).map((s) => s.id),
      );

      const placeholder: LiveSessionObject = {
        id: `local-live-${crypto.randomUUID()}`,
        kind: "live_session",
        status: info.status,
        conversation: [],
        transcription: [],
        durationSeconds: info.durationSeconds,
        createdAt: info.startedAt,
        pending: true,
      };
      setLiveSessions((prev) => [...prev, placeholder]);

      const objectsSegment = kind === "task" ? "tasks" : "chats";

      void (async () => {
        for (let attempt = 0; attempt < LIVE_SYNC_DELAYS_MS.length; attempt++) {
          const delay = LIVE_SYNC_DELAYS_MS[attempt]!;
          if (delay > 0) await sleep(delay, signal);
          if (signal.aborted) return;

          let raw: unknown;
          try {
            const res = await apiFetch(
              `/api/conversations/${objectsSegment}/${chatId}/objects`,
              { credentials: "include", signal },
            );
            if (!res.ok) throw new Error(`Backend вернул ${res.status}`);
            raw = await res.json();
          } catch {
            if (signal.aborted) return;
            if (attempt < LIVE_SYNC_DELAYS_MS.length - 1) continue;
            raw = null;
          }
          if (signal.aborted || chatIdRef.current !== chatId) return;

          const isLastAttempt = attempt === LIVE_SYNC_DELAYS_MS.length - 1;
          const { messages: data, liveSessions: sessions } =
            normalizeConversationObjects(raw);
          const freshSessions = sessions.filter((s) => !knownIds.has(s.id));
          const fresh = freshSessions.length;

          // The backend may already return the session while it is still being
          // finalized (status "active"): that is not the finished state yet.
          const settled =
            fresh > 0 && freshSessions.every((s) => s.status !== "active");
          if (!settled && !isLastAttempt) continue;

          if (raw === null) {
            // Could not reach the server: keep the local cards, stop the spinner
            setLiveSessions((prev) =>
              prev.map((s) => (s.pending ? { ...s, pending: false } : s)),
            );
            return;
          }

          if (!isChatStreaming(chatId) && data.length > 0) {
            clearOptimisticMessages(chatId);
            setMessages(data);
          }

          // The oldest placeholders are the ones the server now has; any that
          // are left (the session never showed up) stay as plain local cards
          setLiveSessions((prev) => [
            ...sessions,
            ...prev
              .filter((s) => s.pending)
              .slice(fresh)
              .map((s) => ({ ...s, pending: false })),
          ]);
          return;
        }
      })();
    },
    [chatId, kind],
  );

  async function streamAI(
    url: string,
    body: Record<string, unknown>,
    onEvent: (event: StreamEvent) => void,
    signal: AbortSignal,
  ) {
    const fetchController = new AbortController();
    let connectTimedOut = false;

    const onParentAbort = () => {
      fetchController.abort(signal.reason);
    };
    if (signal.aborted) {
      onParentAbort();
    } else {
      signal.addEventListener("abort", onParentAbort);
    }

    const connectTimer = setTimeout(() => {
      connectTimedOut = true;
      fetchController.abort(
        new DOMException(CONNECT_TIMEOUT_REASON, "AbortError"),
      );
    }, CONNECT_TIMEOUT_MS);

    let response: Response;
    try {
      response = await fetch(url, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
        signal: fetchController.signal,
      });
      clearTimeout(connectTimer);
    } catch (err) {
      clearTimeout(connectTimer);
      signal.removeEventListener("abort", onParentAbort);

      if (connectTimedOut || isConnectTimeoutError(err)) {
        throw new Error(
          JSON.stringify({
            code: "NETWORK_ERROR",
            message: "Connection timed out. Check your network and try again.",
          }),
        );
      }
      if (isAbortError(err)) throw err;
      throw new Error(
        JSON.stringify({
          code: "NETWORK_ERROR",
          message:
            err instanceof Error ? err.message : "Failed to reach the server",
        }),
      );
    }

    try {
      if (!response.ok || !response.body) {
        let payload: unknown;
        try {
          payload = await response.json();
        } catch {
          payload = {
            code: "HTTP_ERROR",
            message: `Request failed with status ${response.status}`,
            status: response.status,
          };
        }
        throw new Error(
          typeof payload === "string" ? payload : JSON.stringify(payload),
        );
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";

      try {
        while (true) {
          const { done, value } = await reader.read();
          let lines: string[];
          if (done) {
            // The last event may arrive without a trailing newline.
            buffer += decoder.decode();
            if (buffer.trim()) buffer += "\n";
            lines = buffer.split("\n");
            buffer = "";
          } else {
            buffer += decoder.decode(value, { stream: true });
            lines = buffer.split("\n");
            buffer = lines.pop() ?? "";
          }

          for (const line of lines) {
            const trimmed = line.trim();
            if (!trimmed || !trimmed.startsWith("data:")) {
              continue;
            }

            const data = trimmed.slice(5).trim();
            if (!data || data === "[DONE]") {
              continue;
            }

            const event: StreamEvent = JSON.parse(data);
            onEvent(event);
          }

          if (done) break;
        }
      } catch (err) {
        if (isAbortError(err)) throw err;
        throw new Error(
          JSON.stringify({
            code: "STREAM_ERROR",
            message:
              err instanceof Error
                ? err.message
                : "Connection lost while streaming",
          }),
        );
      } finally {
        reader.releaseLock();
      }
    } finally {
      signal.removeEventListener("abort", onParentAbort);
    }
  }

  async function cacheGeneratedFiles(files: GeneratedFile[]) {
    await cacheGeneratedFileIds(files);
  }

  function handleStreamEvent(
    event: StreamEvent,
    updateMessage: (updater: (message: Message) => Message) => void,
  ) {
    switch (event.type) {
      case "step_start": {
        const incoming: AgentStep = {
          id: event.id,
          kind: event.kind,
          label: event.label,
          status: event.status,
          toolName: event.toolName,
          approvalDetails: event.approvalDetails,
          toolDetails: event.toolDetails,
          failedGeneration: event.failedGeneration,
        };

        updateMessage((message) => {
          const steps = message.steps ?? [];
          const label =
            (event.kind === "reasoning" || event.kind === "retracted_text") &&
            !event.label
              ? (message.streamingReasoning ?? incoming.label)
              : incoming.label;
          const newStep = {
            ...incoming,
            label,
            ...(event.kind === "retracted_text" &&
            isLiveRetraction(message.streamingReasoning, event.label)
              ? { animateRetract: true }
              : {}),
          };
          const existingIdx = steps.findIndex((s) => s.id === event.id);
          const nextSteps =
            existingIdx >= 0
              ? steps.map((s, i) =>
                  i === existingIdx ? mergeStep(s, newStep) : s,
                )
              : [...steps, newStep];

          return {
            ...message,
            streamingReasoning:
              event.kind === "reasoning" || event.kind === "retracted_text"
                ? undefined
                : message.streamingReasoning,
            steps: nextSteps,
          };
        });
        break;
      }

      case "step_update":
        updateMessage((message) => ({
          ...message,
          steps: (message.steps ?? []).map((step) =>
            step.id === event.id
              ? mergeStep(step, {
                  status: event.status,
                  approvalDetails: event.approvalDetails,
                  toolDetails: event.toolDetails,
                  failedGeneration: event.failedGeneration,
                })
              : step,
          ),
        }));
        break;

      case "text_delta":
        updateMessage((message) => ({
          ...message,
          streamingReasoning: (message.streamingReasoning ?? "") + event.delta,
        }));
        break;

      case "done":
        updateMessage((message) => ({
          ...message,
          status: event.status,
          text: event.content,
          streamingReasoning: undefined,
          steps: event.steps
            ? mergeStepList(message.steps, event.steps)
            : message.steps,
          ...closePhase(message, event.processingSeconds),
          attachments: [
            ...(message.attachments ?? []),
            ...(event.generatedFiles ?? []).map(generatedFileToAttachment),
          ],
        }));
        void cacheGeneratedFiles(
          event.generatedFiles ?? [],
        );
        break;

      case "error":
        updateMessage((message) => ({
          ...message,
          status: "error",
          text: normalizeErrorText(event.message),
          streamingReasoning: undefined,
          ...closePhase(message),
        }));
        break;
    }
  }

  // The stream handlers live longer than one render: they call the versions of the latest one.
  const handleStreamEventRef = useLatest(handleStreamEvent);
  const retrySendMessageRef = useLatest(retrySendMessage);

  const applyToolUse = useCallback(
    async (decisions: ApprovalDecision[]) => {
      const targetChatId = previousChatIdRef.current;
      if (!targetChatId || isChatStreaming(targetChatId)) return;

      setError(null);

      const userAbort = new AbortController();
      const base = messagesRef.current;

      const withPending = (() => {
        const index = base.findLastIndex(
          (message) =>
            message.role === "assistant" &&
            (message.status === "approval_required" ||
              message.status === "pending"),
        );
        if (index === -1) return base;
        return base.map((message, i) => {
          if (i !== index) return message;
          // Optimistically clear awaiting_approval so reload / re-render
          // does not re-show an already decided ApprovalCard.
          const steps = message.steps?.map((step) => {
            if (step.status !== "awaiting_approval" || !step.approvalDetails) {
              return step;
            }
            const decision = decisions.find(
              (d) => d.requestId === step.approvalDetails!.approvalId,
            );
            if (!decision) return step;
            return {
              ...step,
              status: (decision.action === "confirm" ? "in_progress" : "denied") as typeof step.status,
              approvalDetails: {
                ...step.approvalDetails,
                status: (decision.action === "confirm" ? "approved" : "rejected") as NonNullable<
                  typeof step.approvalDetails
                >["status"],
                appliedAt: new Date().toISOString(),
              },
            };
          });
          return {
            ...message,
            status: "pending" as const,
            steps,
            // New work phase: the time spent waiting for the user is not counted.
            phaseStartedAt: Date.now(),
          };
        });
      })();

      startChatStream(targetChatId, withPending, userAbort);
      notifyTaskRunning(targetChatId, true);
      setMessages(withPending);

      const updateApproveRequiredMessage = (
        updater: (message: Message) => Message,
      ) => {
        updateChatStreamMessages(targetChatId, (prev) => {
          const index = prev.findLastIndex(
            (message) =>
              message.role === "assistant" &&
              (message.status === "approval_required" ||
                message.status === "pending"),
          );
          if (index === -1) return prev;
          return prev.map((message, i) =>
            i === index ? updater(message) : message,
          );
        });
      };

      let receivedStreamEvent = false;
      let receivedTerminalEvent = false;
      let handoffToBackendTask = false;

      try {
        try {
          await streamAI(
            `${process.env.NEXT_PUBLIC_BACKEND_API_URL}/ai/apply_tool`,
            {
              decisions: decisions.map(({ requestId, action, feedback }) => ({
                requestId,
                action,
                ...(feedback?.trim() ? { feedback: feedback.trim() } : {}),
              })),
              mode: getAgentMode(),
              workMode: getWorkMode(),
              locale: locale,
              timezone: timezone,
            },
            (event) => {
              receivedStreamEvent = true;
              if (event.type === "done" || event.type === "error") {
                receivedTerminalEvent = true;
              }
              if (event.type === "error") {
                const accessModal = accessModalFromStreamError(event.message);
                if (accessModal) setModalState(accessModal);
              }
              handleStreamEventRef.current(event, updateApproveRequiredMessage);
            },
            userAbort.signal,
          );
        } catch (err) {
          if (isAbortError(err) && userAbort.signal.aborted) {
            updateChatStreamMessages(targetChatId, (prev) =>
              prev.map((message, index) => {
                if (
                  index === prev.findLastIndex((m) => m.role === "assistant")
                ) {
                  return { ...message, status: "cancelled" };
                }
                return message;
              }),
            );
            return;
          }

          const apiError = parseApiError(err);

          const accessModal = accessModalFor(apiError.code, apiError.detail);
          if (accessModal) {
            setModalState(accessModal);
          }

          {
            const live = getStreamMessages(targetChatId);
            const lastAsst = live?.findLast((m) => m.role === "assistant");
            const stillPending = lastAsst?.status === "pending";
            if (
              stillPending &&
              !receivedTerminalEvent &&
              (receivedStreamEvent || apiError.code === "STREAM_ERROR")
            ) {
              handoffToBackendTask = true;
              return;
            }
          }

          const fallbackText =
            apiError.code === "NETWORK_ERROR" ||
            apiError.code === "STREAM_ERROR"
              ? apiError.message
              : apiError.message ||
                `Failed to handle the request.\nTry again in a moment.\nIf this problem will repeat, please, inform us.`;

          updateChatStreamMessages(targetChatId, (prev) => {
            const index = prev.findLastIndex(
              (message) => message.role === "assistant",
            );
            if (index === -1) return prev;

            return prev.map((message, i) =>
              i === index
                ? {
                    ...message,
                    status: "error",
                    text: normalizeErrorText(fallbackText),
                    ...closePhase(message),
                  }
                : message,
            );
          });

          setError(fallbackText);
        }
      } finally {
        // Stream ended without `done` right after an approval request: settle
        // as approval_required instead of leaving a never-finishing step.
        if (!receivedTerminalEvent) settleAwaitingApproval(targetChatId);
        const finalMessages = getStreamMessages(targetChatId);
        if (finalMessages) {
          setOptimisticMessages(targetChatId, finalMessages);
          if (previousChatIdRef.current === targetChatId) {
            setMessages(finalMessages);
          }
        }
        endChatStream(targetChatId);

        const lastAssistant = finalMessages?.findLast(
          (m) => m.role === "assistant",
        );
        const finishedLocally =
          lastAssistant != null &&
          (lastAssistant.status === "completed" ||
            lastAssistant.status === "approval_required" ||
            lastAssistant.status === "error" ||
            lastAssistant.status === "cancelled");

        if (handoffToBackendTask && !finishedLocally && !receivedTerminalEvent) {
          notifyTaskRunning(targetChatId, true);
          void import("../lib/chatTaskStream").then(({ subscribeToChatTask }) =>
            subscribeToChatTask(targetChatId, "chat", {
              onEnded: (id) => notifyTaskRunning(id, false),
            }),
          );
        } else {
          // Same as sendMessage: clear isTaskRunning
          notifyTaskRunning(targetChatId, false);
        }
      }
    },
    [locale, timezone, setModalState, messagesRef, handleStreamEventRef],
  );

  const sendMessage = useCallback(
    async (
      prompt: string,
      attachments: Attachment[] = [],
      fileIds: string[] = [],
      newChatId?: string,
    ) => {
      const targetChatId = newChatId ?? chatId;
      if (!targetChatId) return;

      if (isChatStreaming(targetChatId)) return;

      const userAbort = new AbortController();

      const optimisticUserMsg: Message = {
        id: crypto.randomUUID(),
        role: "user",
        status: "completed",
        text: prompt,
        attachments: attachments,
        createdAt: new Date().toISOString(),
        applyToolUse: applyToolUse,
      };

      const optimisticAgentMessage: Message = {
        id: crypto.randomUUID(),
        role: "assistant",
        status: "pending",
        text: "",
        createdAt: new Date().toISOString(),
        phaseStartedAt: Date.now(),
        applyToolUse: applyToolUse,
      };

      const baseMessages =
        targetChatId === chatId
          ? messagesRef.current
          : (getStreamMessages(targetChatId) ??
            getOptimisticMessages(targetChatId));

      const nextMessages = [
        ...baseMessages,
        optimisticUserMsg,
        optimisticAgentMessage,
      ];

      setOptimisticMessages(targetChatId, nextMessages);
      startChatStream(targetChatId, nextMessages, userAbort);
      notifyTaskRunning(targetChatId, true);

      if (targetChatId === chatId || !chatId) {
        setMessages(nextMessages);
        setLoading(false);
        setError(null);
      }

      const updateLastAssistantMessage = (
        updater: (message: Message) => Message,
      ) => {
        updateChatStreamMessages(targetChatId, (prev) => {
          const index = prev.findLastIndex((m) => m.role === "assistant");
          if (index === -1) return prev;
          return prev.map((message, i) =>
            i === index ? updater(message) : message,
          );
        });
      };

      let receivedStreamEvent = false;
      let receivedTerminalEvent = false; // done / terminal error — do not resubscribe
      let handoffToBackendTask = false;

      try {
        try {
          await streamAI(
            `${process.env.NEXT_PUBLIC_BACKEND_API_URL}/ai/zeyrix/stream`,
            {
              chatId: targetChatId,
              fileIds,
              userPrompt: prompt,
              mode: getAgentMode(),
              workMode: getWorkMode(),
              locale: locale,
              timezone: timezone,
            },
            (event) => {
              receivedStreamEvent = true;
              if (event.type === "done" || event.type === "error") {
                receivedTerminalEvent = true;
              }
              if (event.type === "error") {
                const accessModal = accessModalFromStreamError(event.message);
                if (accessModal) setModalState(accessModal);
              }
              handleStreamEventRef.current(event, updateLastAssistantMessage);
            },
            userAbort.signal,
          );
        } catch (error) {
          if (isAbortError(error) && userAbort.signal.aborted) {
            updateChatStreamMessages(targetChatId, (prev) =>
              prev.map((message, index) => {
                if (
                  index === prev.findLastIndex((m) => m.role === "assistant")
                ) {
                  return { ...message, status: "cancelled" };
                }
                return message;
              }),
            );
            return;
          }

          const apiError = parseApiError(error);

          const accessModal = accessModalFor(apiError.code, apiError.detail);
          if (accessModal) {
            setModalState(accessModal);
          }

          // Only hand off if the assistant is still pending locally.
          // Stream close after a successful run often throws STREAM_ERROR even
          // when `done` was applied — never resubscribe in that case.
          {
            const live = getStreamMessages(targetChatId);
            const lastAsst = live?.findLast((m) => m.role === "assistant");
            const stillPending = lastAsst?.status === "pending";
            if (
              stillPending &&
              !receivedTerminalEvent &&
              (receivedStreamEvent || apiError.code === "STREAM_ERROR")
            ) {
              handoffToBackendTask = true;
              return;
            }
          }

          updateChatStreamMessages(targetChatId, (prev) => {
            const next = [...prev];
            const lastAgentIndex = next.findLastIndex(
              (message) => message.role === "assistant",
            );
            if (lastAgentIndex !== -1) {
              next.splice(lastAgentIndex, 1);
            }

            const lastUserIndex = next.findLastIndex(
              (message) => message.role === "user",
            );
            if (lastUserIndex !== -1) {
              next[lastUserIndex] = {
                ...next[lastUserIndex],
                status: "error",
                notSent: true,
                retrySendMessage: (...args) => retrySendMessageRef.current(...args),
              };
            }

            return next;
          });
        }
      } finally {
        // Stream ended without `done` right after an approval request: settle
        // as approval_required instead of leaving a never-finishing step.
        if (!receivedTerminalEvent) settleAwaitingApproval(targetChatId);
        const finalMessages = getStreamMessages(targetChatId);
        if (finalMessages) {
          setOptimisticMessages(targetChatId, finalMessages);
          if (previousChatIdRef.current === targetChatId) {
            setMessages(finalMessages);
          }
        }
        endChatStream(targetChatId);

        const lastAssistant = finalMessages?.findLast(
          (m) => m.role === "assistant",
        );
        // Terminal statuses mean the run finished (or paused on approval).
        // Force isTaskRunning=false so we never resubscribe to a finished task.
        const finishedLocally =
          lastAssistant != null &&
          (lastAssistant.status === "completed" ||
            lastAssistant.status === "approval_required" ||
            lastAssistant.status === "error" ||
            lastAssistant.status === "cancelled");

        if (handoffToBackendTask && !finishedLocally && !receivedTerminalEvent) {
          notifyTaskRunning(targetChatId, true);
          void import("../lib/chatTaskStream").then(({ subscribeToChatTask }) =>
            subscribeToChatTask(targetChatId, "chat", {
              onEnded: (id) => notifyTaskRunning(id, false),
            }),
          );
        } else {
          // Clear isTaskRunning so load/visibility won't call
          // subscribe_to_task for an already-finished generation.
          notifyTaskRunning(targetChatId, false);
        }
      }
    },
    [chatId, locale, timezone, setModalState, messagesRef, applyToolUse, handleStreamEventRef, retrySendMessageRef],
  );

  async function retrySendMessage(id: string, prompt: string, attachments: Attachment[], deleteFromLocal: boolean = true) {
    if (deleteFromLocal) {
      setMessages((prev) =>
        prev.filter((message) => message.id !== id)
      );
    }

    const fileIds = attachments.map((attachment) => attachment.fileId)

    try {
      await sendMessage(prompt, attachments, fileIds)
    } catch {
      // sendMessage shows its own errors
    }
  }


  const [stopping, setStopping] = useState(false);
  const stoppingRef = useRef(false);

  const stopGeneration = useCallback(() => {
    if (!chatId || stoppingRef.current) return;

    const stoppedPayload = JSON.stringify({
      error_code: "STOPPED_BY_USER",
      status_code: 499,
    });

    const markStopped = (prev: Message[]) => {
      const asstIndex = prev.findLastIndex(
        (m) =>
          m.role === "assistant" &&
          (m.status === "pending" || m.status === "approval_required"),
      );
      if (asstIndex === -1) return prev;
      const userIndex = prev.findLastIndex(
        (m, i) => i < asstIndex && m.role === "user",
      );
      return prev.map((m, i) => {
        if (i === asstIndex) {
          return {
            ...m,
            status: "error" as const,
            text: stoppedPayload,
            streamingReasoning: undefined,
            pendingSkeleton: false,
            processingSeconds: currentWorkSeconds(m),
            phaseStartedAt: undefined,
          };
        }
        if (i === userIndex) {
          return { ...m, status: "error" as const, notSent: false };
        }
        return m;
      });
    };

    stoppingRef.current = true;
    setStopping(true);

    void import("../lib/chatTaskStream")
      .then(async ({ cancelChatTask }) => {
        const ok = await cancelChatTask(chatId, kind);
        // Only mutate local message after backend confirms cancel.
        // If cancel failed, agent likely finished in the race window — leave UI.
        // cancelChatTask already updates the stream store; sync React state too
        // (needed when there was no live session, e.g. approval_required).
        if (ok) {
          setMessages(markStopped);
          setOptimisticMessages(chatId, markStopped(messagesRef.current));
        }
      })
      .finally(() => {
        stoppingRef.current = false;
        setStopping(false);
      });
  }, [chatId, kind, messagesRef]);

  return {
    messages,
    timeline,
    liveSessions,
    loading,
    error,
    sending,
    stopping,
    sendMessage,
    applyToolUse,
    retrySendMessage,
    stopGeneration,
    setShouldMessagesLoad,
    onLiveCallEnded,
  };
}
