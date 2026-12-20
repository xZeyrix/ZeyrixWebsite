"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { wsUrl } from "../lib/api";

export type LiveCallStatus =
  | "idle"
  | "connecting"
  | "live"
  | "error"
  | "ended";

export type TranscriptRole = "user" | "agent";

export type TranscriptTurn = {
  id: string;
  role: TranscriptRole;
  text: string;
};

/** A call that was actually connected has ended (hang up, server close, error). */
export type LiveCallEndedInfo = {
  chatId: string;
  /** ISO time the connection was established */
  startedAt: string;
  durationSeconds: number;
  status: "ended" | "error";
};

type UseLiveCallOptions = {
  /** Required by backend — live is only for existing chats */
  chatId?: string;
  voice?: string;
  locale?: string;
  /**
   * Fired once per connected call, right after it ends. Not fired when the
   * hook unmounts (e.g. the user left the chat) or if the call never connected.
   */
  onEnded?: (info: LiveCallEndedInfo) => void;
};

/**
 * Chunks shorter than this are always treated as real deltas. Dedupe heuristics
 * on tiny chunks drop legitimate text ("ха" + "ха", "а" after "...а").
 */
const MIN_DEDUPE_LENGTH = 8;

/**
 * Live transcription APIs send mostly deltas: "При" + "вет" + " мир" + "!".
 * Whitespace is part of the delta (tokens carry their leading space), so the
 * chunk must be appended verbatim — never trimmed. Emptiness is checked on a
 * trimmed *copy* only.
 *
 * Occasionally a provider re-sends a cumulative snapshot or an exact duplicate
 * of a long phrase; that is detected only for chunks long enough to be
 * unambiguous.
 */
function mergeTranscript(prev: string, incoming: string): string {
  if (!incoming || !incoming.trim()) {
    // Whitespace-only chunk: keep it between words, but never lead with it.
    return prev && incoming ? `${prev}${incoming}` : prev;
  }

  // Leading whitespace of the very first chunk is meaningless in a turn.
  if (!prev) return incoming.trimStart();

  if (incoming.trim().length >= MIN_DEDUPE_LENGTH) {
    if (incoming === prev) return prev;
    if (incoming.startsWith(prev)) return incoming;
    if (prev.startsWith(incoming)) return prev;
    if (prev.endsWith(incoming)) return prev;
  }

  return `${prev}${incoming}`;
}

function appendOrUpdateTurn(
  turns: TranscriptTurn[],
  role: TranscriptRole,
  incoming: string,
): TranscriptTurn[] {
  const last = turns[turns.length - 1];
  if (last && last.role === role) {
    const merged = mergeTranscript(last.text, incoming);
    if (merged === last.text) return turns;
    return [...turns.slice(0, -1), { ...last, text: merged }];
  }
  return [
    ...turns,
    { id: crypto.randomUUID(), role, text: mergeTranscript("", incoming) },
  ];
}

function floatTo16BitPCM(float32: Float32Array): ArrayBuffer {
  const buffer = new ArrayBuffer(float32.length * 2);
  const view = new DataView(buffer);
  for (let i = 0; i < float32.length; i++) {
    const s = Math.max(-1, Math.min(1, float32[i]!));
    view.setInt16(i * 2, s < 0 ? s * 0x8000 : s * 0x7fff, true);
  }
  return buffer;
}

function parsePcmRate(mimeType: string | null): number {
  if (!mimeType) return 24000;
  const match = /rate=(\d+)/i.exec(mimeType);
  if (match) return Number(match[1]);
  return 24000;
}

/**
 * Live voice session against WS /ai/zeyrix/live
 *
 * Session is owned by a monotonic generation id so React Strict Mode
 * re-mount / effect re-run cannot tear down a newer connection.
 */
export function useLiveCall(options: UseLiveCallOptions = {}) {
  const [status, setStatus] = useState<LiveCallStatus>("idle");
  const [error, setError] = useState<string | null>(null);
  const [turns, setTurns] = useState<TranscriptTurn[]>([]);
  const [muted, setMutedState] = useState(false);
  const mutedRef = useRef(false);

  const wsRef = useRef<WebSocket | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const captureCtxRef = useRef<AudioContext | null>(null);
  const playbackCtxRef = useRef<AudioContext | null>(null);
  const processorRef = useRef<ScriptProcessorNode | null>(null);
  const silentGainRef = useRef<GainNode | null>(null);
  const outputMimeRef = useRef<string | null>(null);
  const nextPlayTimeRef = useRef(0);
  const generationRef = useRef(0);
  const intentionalCloseRef = useRef(false);

  // Always the chat currently selected in the UI. start() is a long-lived
  // callback, so it must read this at call time instead of closing over the
  // `options.chatId` of whichever render created it (that sent the id of a
  // previously opened chat).
  const chatIdRef = useRef(options.chatId);
  useEffect(() => {
    chatIdRef.current = options.chatId;
  }, [options.chatId]);

  const onEndedRef = useRef(options.onEnded);
  useEffect(() => {
    onEndedRef.current = options.onEnded;
  }, [options.onEnded]);

  /** Set once the socket is open; cleared when the call is reported as ended. */
  const sessionRef = useRef<{ chatId: string; startedAtMs: number } | null>(
    null,
  );

  /** Report the end of a connected call exactly once. */
  const finishSession = useCallback((status: "ended" | "error") => {
    const session = sessionRef.current;
    if (!session) return;
    sessionRef.current = null;
    onEndedRef.current?.({
      chatId: session.chatId,
      startedAt: new Date(session.startedAtMs).toISOString(),
      durationSeconds: Math.max(0, (Date.now() - session.startedAtMs) / 1000),
      status,
    });
  }, []);

  const tearDownMedia = useCallback(() => {
    try {
      processorRef.current?.disconnect();
    } catch {
      /* ignore */
    }
    processorRef.current = null;
    try {
      silentGainRef.current?.disconnect();
    } catch {
      /* ignore */
    }
    silentGainRef.current = null;

    mediaStreamRef.current?.getTracks().forEach((t) => t.stop());
    mediaStreamRef.current = null;

    void captureCtxRef.current?.close().catch(() => {});
    captureCtxRef.current = null;

    void playbackCtxRef.current?.close().catch(() => {});
    playbackCtxRef.current = null;
    nextPlayTimeRef.current = 0;
  }, []);

  const closeSocket = useCallback((sendClose: boolean) => {
    const ws = wsRef.current;
    wsRef.current = null;
    if (!ws) return;
    if (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING) {
      try {
        if (sendClose && ws.readyState === WebSocket.OPEN) {
          ws.send(JSON.stringify({ type: "close" }));
        }
        ws.close();
      } catch {
        /* ignore */
      }
    }
  }, []);

  const cleanup = useCallback(
    (opts?: { intentional?: boolean; generation?: number }) => {
      if (
        opts?.generation != null &&
        opts.generation !== generationRef.current
      ) {
        // Stale cleanup from an older start() — do not kill the new session
        return;
      }
      if (opts?.intentional) intentionalCloseRef.current = true;
      tearDownMedia();
      closeSocket(Boolean(opts?.intentional));
    },
    [closeSocket, tearDownMedia],
  );

  const playPcmChunk = useCallback(async (data: ArrayBuffer) => {
    let ctx = playbackCtxRef.current;
    if (!ctx || ctx.state === "closed") {
      ctx = new AudioContext();
      playbackCtxRef.current = ctx;
      nextPlayTimeRef.current = 0;
    }
    if (ctx.state === "suspended") {
      try {
        await ctx.resume();
      } catch {
        /* autoplay policy — will retry on next chunk after gesture */
      }
    }

    const rate = parsePcmRate(outputMimeRef.current);
    const int16 = new Int16Array(data);
    if (int16.length === 0) return;

    const float32 = new Float32Array(int16.length);
    for (let i = 0; i < int16.length; i++) {
      float32[i] = (int16[i] ?? 0) / 0x8000;
    }

    const buffer = ctx.createBuffer(1, float32.length, rate);
    buffer.copyToChannel(float32, 0);

    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.connect(ctx.destination);

    const now = ctx.currentTime;
    const startAt = Math.max(now + 0.05, nextPlayTimeRef.current);
    try {
      source.start(startAt);
      nextPlayTimeRef.current = startAt + buffer.duration;
    } catch {
      /* ignore schedule errors after context close */
    }
  }, []);

  /**
   * Starts a call for `targetChatId` (e.g. a chat that was just created for this
   * call) or, when omitted, for the chat currently selected in the UI.
   */
  const start = useCallback(async (targetChatId?: string) => {
    // Snapshot the target chat for this session up front
    const chatId = targetChatId ?? chatIdRef.current;

    // A previous connected session that was never reported (should not happen
    // via the UI) must not be silently dropped
    finishSession("ended");

    // Bump generation so any concurrent/stale cleanup is ignored
    const generation = ++generationRef.current;
    intentionalCloseRef.current = false;

    // Kill previous session media/socket without bumping generation again
    tearDownMedia();
    closeSocket(true);

    setError(null);
    setTurns([]);
    mutedRef.current = false;
    setMutedState(false);
    setStatus("connecting");

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          channelCount: 1,
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });
      if (generation !== generationRef.current) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      mediaStreamRef.current = stream;

      if (!chatId) {
        throw new Error("Live call requires an existing chat");
      }

      const params = new URLSearchParams();
      params.set("chatId", chatId);
      if (options.voice) params.set("voice", options.voice);
      if (options.locale) params.set("locale", options.locale);
      const url = `${wsUrl("/ai/zeyrix/live")}?${params.toString()}`;

      const ws = new WebSocket(url);
      ws.binaryType = "arraybuffer";
      wsRef.current = ws;

      await new Promise<void>((resolve, reject) => {
        const onOpen = () => {
          cleanupListeners();
          resolve();
        };
        const onError = () => {
          cleanupListeners();
          reject(new Error("WebSocket connection failed"));
        };
        const onClose = (ev: CloseEvent) => {
          cleanupListeners();
          reject(
            new Error(ev.reason || `WebSocket closed (${ev.code})`),
          );
        };
        function cleanupListeners() {
          ws.removeEventListener("open", onOpen);
          ws.removeEventListener("error", onError);
          ws.removeEventListener("close", onClose);
        }
        ws.addEventListener("open", onOpen);
        ws.addEventListener("error", onError);
        ws.addEventListener("close", onClose);
      });

      if (generation !== generationRef.current) {
        try {
          ws.close();
        } catch {
          /* ignore */
        }
        return;
      }

      // The server now has a live session for this chat
      sessionRef.current = { chatId, startedAtMs: Date.now() };

      // Capture mic → PCM 16-bit LE
      const captureCtx = new AudioContext({ sampleRate: 16000 });
      captureCtxRef.current = captureCtx;
      if (captureCtx.state === "suspended") {
        await captureCtx.resume();
      }

      const source = captureCtx.createMediaStreamSource(stream);
      const processor = captureCtx.createScriptProcessor(4096, 1, 1);
      processorRef.current = processor;

      // Silent gain so the processor graph stays alive without ear feedback
      const silentGain = captureCtx.createGain();
      silentGain.gain.value = 0;
      silentGainRef.current = silentGain;

      processor.onaudioprocess = (event) => {
        if (generation !== generationRef.current) return;
        const wsNow = wsRef.current;
        if (!wsNow || wsNow.readyState !== WebSocket.OPEN) return;
        try {
          // Always send a frame while the call is live.
          // When muted, send silence (zeros) so the server VAD can finalize
          // the current utterance. Skipping sends entirely used to "hold"
          // speech until unmute.
          if (mutedRef.current) {
            const frames = event.inputBuffer.length;
            wsNow.send(new ArrayBuffer(frames * 2)); // PCM16 silence
            return;
          }
          const input = event.inputBuffer.getChannelData(0);
          wsNow.send(floatTo16BitPCM(input));
        } catch {
          /* socket may have closed mid-callback */
        }
      };

      source.connect(processor);
      processor.connect(silentGain);
      silentGain.connect(captureCtx.destination);

      ws.onmessage = (event) => {
        if (generation !== generationRef.current) return;

        if (typeof event.data === "string") {
          try {
            const msg = JSON.parse(event.data) as {
              type?: string;
              text?: string;
              mime_type?: string;
              message?: string;
            };
            switch (msg.type) {
              case "audio_format":
                outputMimeRef.current = msg.mime_type ?? null;
                break;
              case "input_transcription":
                if (msg.text) {
                  setTurns((prev) => appendOrUpdateTurn(prev, "user", msg.text!));
                }
                break;
              case "output_transcription":
                if (msg.text) {
                  setTurns((prev) => appendOrUpdateTurn(prev, "agent", msg.text!));
                }
                break;
              case "interrupted":
                nextPlayTimeRef.current = 0;
                break;
              case "error":
                setError(msg.message || "Live session error");
                setStatus("error");
                finishSession("error");
                cleanup({ generation });
                break;
            }
          } catch {
            /* ignore non-json text */
          }
          return;
        }

        if (event.data instanceof ArrayBuffer) {
          void playPcmChunk(event.data);
        } else if (event.data instanceof Blob) {
          void event.data.arrayBuffer().then((buf) => {
            if (generation === generationRef.current) void playPcmChunk(buf);
          });
        }
      };

      ws.onclose = () => {
        if (generation !== generationRef.current) return;
        tearDownMedia();
        wsRef.current = null;
        finishSession("ended");
        if (intentionalCloseRef.current) {
          setStatus("ended");
        } else {
          // Server closed the socket (often after one model turn — see backend FIRST_COMPLETED)
          setStatus("ended");
          setError((prev) => prev ?? "Connection closed by server");
        }
      };

      ws.onerror = () => {
        // onclose will follow
      };

      if (generation === generationRef.current) {
        setStatus("live");
      }
    } catch (err) {
      if (generation !== generationRef.current) return;
      const message =
        err instanceof Error ? err.message : "Failed to start live call";
      setError(message);
      setStatus("error");
      finishSession("error");
      cleanup({ generation });
    }
  }, [
    cleanup,
    closeSocket,
    finishSession,
    options.voice,
    playPcmChunk,
    tearDownMedia,
  ]);

  const setMuted = useCallback((value: boolean) => {
    const wasMuted = mutedRef.current;
    mutedRef.current = value;
    setMutedState(value);
    // Gate the track so the OS/browser mic indicator matches UX.
    // Capture graph keeps running; onaudioprocess sends silence while muted.
    mediaStreamRef.current?.getAudioTracks().forEach((track) => {
      track.enabled = !value;
    });

    // Rising edge of mute: ask the live session to close the current user turn
    // so speech spoken just before mute is not held until the next unmute.
    if (value && !wasMuted) {
      const ws = wsRef.current;
      if (ws && ws.readyState === WebSocket.OPEN) {
        try {
          ws.send(JSON.stringify({ type: "audio_stream_end" }));
        } catch {
          /* ignore */
        }
      }
    }
  }, []);

  const stop = useCallback(() => {
    intentionalCloseRef.current = true;
    generationRef.current += 1; // invalidate in-flight start
    mutedRef.current = false;
    setMutedState(false);
    tearDownMedia();
    closeSocket(true);
    setStatus("ended");
    finishSession("ended");
  }, [closeSocket, finishSession, tearDownMedia]);

  useEffect(() => {
    return () => {
      // Unmount (e.g. the user left the chat): the call is cut, but nobody is
      // left to show a card for it, so it is deliberately not reported.
      sessionRef.current = null;
      intentionalCloseRef.current = true;
      generationRef.current += 1;
      tearDownMedia();
      closeSocket(true);
    };
  }, [closeSocket, tearDownMedia]);

  return {
    status,
    error,
    turns,
    muted,
    setMuted,
    start,
    stop,
  };
}
