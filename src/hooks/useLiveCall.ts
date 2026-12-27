"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { wsUrl } from "../lib/api";
import { getAgentMode } from "../lib/agentMode";
import { getWorkMode } from "@/src/lib/workMode";
import { getLiveMode } from "@/src/lib/liveMode";

export type LiveCallStatus =
  | "idle"
  | "connecting"
  | "live"
  | "error"
  | "ended";

/** What is happening on a connected call right now. */
export type LiveCallActivity = "listening" | "thinking" | "speaking";

/** Why the reply may be late because of the user's own connection. */
export type LiveCallNetworkIssue = "slow" | "offline";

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

const MONITOR_INTERVAL_MS = 100;
/** Quieter than this is never speech, however silent the room is. */
const MIN_SPEECH_RMS = 0.015;
/** Shorter sounds (clicks, coughs) do not count as a phrase. */
const MIN_SPEECH_MS = 300;
/** A pause this long means the phrase is over and the agent has it. */
const END_OF_SPEECH_MS = 900;
/** Gaps between audio chunks shorter than this are still the same reply. */
const AGENT_HOLD_MS = 400;
/** A transcript this soon after the reply belongs to the phrase already answered. */
const LATE_TRANSCRIPT_MS = 2000;
/** Nothing was transcribed: it was most likely noise, stop waiting. */
const UNHEARD_THINKING_MS = 10_000;
const MAX_THINKING_MS = 60_000;
/** About 1.5 s of microphone audio (16 kHz PCM16) stuck in the socket. */
const UPLOAD_BACKLOG_BYTES = 48_000;
const BACKLOG_HOLD_MS = 1000;
/** Thinking longer than this on a weak connection shows the warning. */
const SLOW_REPLY_MS = 4000;
/** No word about the greeting this long after connecting: stop holding the microphone. */
const GREETING_WAIT_MS = 15_000;
/** The longest a greeting may hold the microphone, whatever happens to its playback. */
const GREETING_MAX_MS = 40_000;
/** Louder and longer than this talks over a greeting. Higher than for a phrase: the speakers are playing. */
const BARGE_IN_RMS = 0.04;
const BARGE_IN_MS = 300;

function readRms(analyser: AnalyserNode | null): number {
  if (!analyser) return 0;
  const samples = new Float32Array(analyser.fftSize);
  analyser.getFloatTimeDomainData(samples);
  let sum = 0;
  for (const s of samples) sum += s * s;
  return Math.sqrt(sum / samples.length);
}

/** Loudness for the visuals, 0..1. The square root makes quiet speech visible. */
function toLevel(rms: number): number {
  return Math.min(1, Math.sqrt(Math.max(0, rms - 0.008)) * 2.5);
}

/** Network Information API: not in every browser, so only a hint. */
function isConnectionWeak(): boolean {
  const connection = (
    navigator as Navigator & {
      connection?: { effectiveType?: string; rtt?: number; downlink?: number };
    }
  ).connection;
  if (!connection) return false;
  const { effectiveType, rtt, downlink } = connection;
  return (
    (effectiveType !== undefined && effectiveType !== "4g") ||
    (rtt !== undefined && rtt >= 600) ||
    (downlink !== undefined && downlink > 0 && downlink < 0.5)
  );
}

/** The user's current phrase, as far as the client can tell. */
function emptyPhrase() {
  return {
    voicedMs: 0,
    lastVoiceAt: 0,
    /** Said something, the pause after it has not passed yet */
    pending: false,
    /** The server transcribed it */
    heard: false,
    thinkingSince: null as number | null,
  };
}

/**
 * The greeting that opens a call. A blocking one warns about personal data: the user is not heard until it has been
 * played. Any other one stops as soon as the user talks over it.
 */
function newGreeting() {
  return {
    /** "waiting" until the server says what kind of greeting comes */
    phase: "waiting" as "waiting" | "playing" | "done",
    blocking: false,
    /** All of its audio has arrived */
    ended: false,
    /** It was talked over: the rest of its audio is not played */
    dropRest: false,
    since: Date.now(),
    voicedMs: 0,
  };
}

/** Nothing of the user is sent: before the kind of greeting is known, and while a blocking one plays. */
function holdsMic(greeting: ReturnType<typeof newGreeting>): boolean {
  return (
    greeting.phase === "waiting" ||
    (greeting.phase === "playing" && greeting.blocking)
  );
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
  const [activity, setActivity] = useState<LiveCallActivity>("listening");
  const [networkIssue, setNetworkIssue] = useState<LiveCallNetworkIssue | null>(
    null,
  );
  const micAnalyserRef = useRef<AnalyserNode | null>(null);
  const playbackAnalyserRef = useRef<AnalyserNode | null>(null);
  const playbackSourcesRef = useRef(new Set<AudioBufferSourceNode>());
  const phraseRef = useRef(emptyPhrase());
  const greetingRef = useRef(newGreeting());
  /** A blocking greeting is playing: the UI says why the user is not heard yet. */
  const [greetingHold, setGreetingHold] = useState(false);
  const agentAudioAtRef = useRef(0);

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

  /** Drops the reply audio that is queued but not played yet. */
  const stopPlayback = useCallback(() => {
    playbackSourcesRef.current.forEach((source) => {
      try {
        source.stop();
      } catch {
        /* already stopped */
      }
    });
    playbackSourcesRef.current.clear();
    nextPlayTimeRef.current = 0;
  }, []);

  const finishGreeting = useCallback(() => {
    greetingRef.current.phase = "done";
    setGreetingHold(false);
  }, []);

  const tearDownMedia = useCallback(() => {
    stopPlayback();
    micAnalyserRef.current = null;
    playbackAnalyserRef.current = null;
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
  }, [stopPlayback]);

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
      playbackAnalyserRef.current = null;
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
    let analyser = playbackAnalyserRef.current;
    if (!analyser) {
      analyser = ctx.createAnalyser();
      analyser.fftSize = 1024;
      analyser.connect(ctx.destination);
      playbackAnalyserRef.current = analyser;
    }
    source.connect(analyser);
    playbackSourcesRef.current.add(source);
    source.onended = () => playbackSourcesRef.current.delete(source);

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
    setActivity("listening");
    setNetworkIssue(null);
    phraseRef.current = emptyPhrase();
    greetingRef.current = newGreeting();
    setGreetingHold(false);
    agentAudioAtRef.current = 0;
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
      params.set("mode", getAgentMode());
      params.set("workMode", getWorkMode());
      params.set("liveMode", getLiveMode());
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
      greetingRef.current.since = Date.now();

      // Listen before anything else is awaited: the greeting arrives at once, and
      // a message nobody listens for is lost
      ws.onmessage = (event) => {
        if (generation !== generationRef.current) return;

        if (typeof event.data === "string") {
          try {
            const msg = JSON.parse(event.data) as {
              type?: string;
              text?: string;
              mime_type?: string;
              blocking?: boolean;
              message?: string;
              error_code?: string;
            };
            switch (msg.type) {
              case "greeting":
                greetingRef.current = {
                  ...newGreeting(),
                  phase: "playing",
                  blocking: Boolean(msg.blocking),
                };
                setGreetingHold(Boolean(msg.blocking));
                break;
              case "greeting_end":
                greetingRef.current.ended = true;
                greetingRef.current.dropRest = false;
                break;
              case "audio_format":
                outputMimeRef.current = msg.mime_type ?? null;
                break;
              case "input_transcription":
                if (msg.text) {
                  // A transcript that trails the reply must not start a new wait
                  if (Date.now() - agentAudioAtRef.current > LATE_TRANSCRIPT_MS) {
                    const phrase = phraseRef.current;
                    phrase.heard = true;
                    if (!phrase.pending && phrase.thinkingSince === null) {
                      phrase.pending = true;
                      phrase.lastVoiceAt = Date.now();
                    }
                  }
                  setTurns((prev) => appendOrUpdateTurn(prev, "user", msg.text!));
                }
                break;
              case "output_transcription":
                if (msg.text) {
                  phraseRef.current = emptyPhrase();
                  setTurns((prev) => appendOrUpdateTurn(prev, "agent", msg.text!));
                }
                break;
              case "interrupted":
                stopPlayback();
                agentAudioAtRef.current = 0;
                finishGreeting();
                break;
              case "error":
                // A code the overlay translates; any other error comes with its own text.
                setError(
                  msg.error_code === "NO_AVAILABLE_MODEL"
                    ? msg.error_code
                    : msg.message || "Live session error",
                );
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

        if (greetingRef.current.dropRest) return;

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
          setStatus((prev) => (prev === "error" ? prev : "ended"));
        } else {
          // Server closed the socket (often after one model turn — see backend FIRST_COMPLETED)
          setStatus((prev) => (prev === "error" ? prev : "ended"));
          setError((prev) => prev ?? "Connection closed by server");
        }
      };

      ws.onerror = () => {
        // onclose will follow
      };

      // Capture mic → PCM 16-bit LE
      const captureCtx = new AudioContext({ sampleRate: 16000 });
      captureCtxRef.current = captureCtx;
      if (captureCtx.state === "suspended") {
        await captureCtx.resume().catch(() => {});
      }
      // The call may have ended meanwhile (an error from the server, a hang-up)
      if (generation !== generationRef.current || ws.readyState !== WebSocket.OPEN) {
        return;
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
          // When muted or during a blocking greeting, send silence (zeros) so the server VAD can finalize
          // the current utterance. Skipping sends entirely used to "hold"
          // speech until unmute.
          if (mutedRef.current || holdsMic(greetingRef.current)) {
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

      const micAnalyser = captureCtx.createAnalyser();
      micAnalyser.fftSize = 1024;
      micAnalyserRef.current = micAnalyser;
      source.connect(micAnalyser);

      source.connect(processor);
      processor.connect(silentGain);
      silentGain.connect(captureCtx.destination);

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
    finishGreeting,
    finishSession,
    options.locale,
    playPcmChunk,
    stopPlayback,
    tearDownMedia,
  ]);

  const setMuted = useCallback((value: boolean) => {
    const wasMuted = mutedRef.current;
    mutedRef.current = value;
    setMutedState(value);
    // Muting ends the phrase right away
    if (value) phraseRef.current.lastVoiceAt = 0;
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

  // Follows the call: who is talking, whether a reply is awaited, and whether
  // the user's connection is what holds it up.
  useEffect(() => {
    if (status !== "live") return;
    let noiseFloor = 0;
    let previousTick = Date.now();
    let backlogSince: number | null = null;

    const tick = () => {
      const now = Date.now();
      const elapsed = now - previousTick;
      previousTick = now;

      const ctx = playbackCtxRef.current;
      if (ctx && nextPlayTimeRef.current > ctx.currentTime) {
        agentAudioAtRef.current = now;
      }
      const speaking = now - agentAudioAtRef.current < AGENT_HOLD_MS;

      const greeting = greetingRef.current;
      if (greeting.phase === "waiting") {
        if (now - greeting.since > GREETING_WAIT_MS) finishGreeting();
      } else if (greeting.phase === "playing") {
        // A suspended context plays nothing: the warning has not been heard then
        const played =
          greeting.ended &&
          (!ctx ||
            (ctx.state === "running" &&
              nextPlayTimeRef.current <= ctx.currentTime));
        if (played || now - greeting.since > GREETING_MAX_MS) {
          finishGreeting();
        } else if (!greeting.blocking && !mutedRef.current) {
          const loud = readRms(micAnalyserRef.current) > BARGE_IN_RMS;
          greeting.voicedMs = loud ? greeting.voicedMs + elapsed : 0;
          if (greeting.voicedMs >= BARGE_IN_MS) {
            stopPlayback();
            agentAudioAtRef.current = 0;
            greeting.dropRest = !greeting.ended;
            finishGreeting();
          }
        }
      }

      if (speaking || holdsMic(greeting)) {
        phraseRef.current = emptyPhrase();
      } else {
        const phrase = phraseRef.current;
        const rms = mutedRef.current ? 0 : readRms(micAnalyserRef.current);
        const voiced = rms > Math.max(MIN_SPEECH_RMS, noiseFloor * 3);
        // Adapts slowly to loud sounds, so a steady noise stops counting
        noiseFloor += (rms - noiseFloor) * (voiced ? 0.005 : 0.1);

        if (voiced) {
          phrase.voicedMs += elapsed;
          phrase.lastVoiceAt = now;
          if (phrase.voicedMs >= MIN_SPEECH_MS) {
            phrase.pending = true;
            phrase.thinkingSince = null;
          }
        } else if (now - phrase.lastVoiceAt >= END_OF_SPEECH_MS) {
          phrase.voicedMs = 0;
          if (phrase.pending) {
            phrase.pending = false;
            phrase.thinkingSince = now;
          }
        }
      }

      const socket = wsRef.current;
      if (socket && socket.bufferedAmount > UPLOAD_BACKLOG_BYTES) {
        backlogSince ??= now;
      } else {
        backlogSince = null;
      }
      const backlogged =
        backlogSince !== null && now - backlogSince >= BACKLOG_HOLD_MS;
      const weak = backlogged || isConnectionWeak();

      const { thinkingSince, heard } = phraseRef.current;
      const limit = heard || weak ? MAX_THINKING_MS : UNHEARD_THINKING_MS;
      const waitedMs = thinkingSince === null ? 0 : now - thinkingSince;
      if (waitedMs > limit) phraseRef.current = emptyPhrase();

      setActivity(
        speaking
          ? "speaking"
          : phraseRef.current.thinkingSince !== null
            ? "thinking"
            : "listening",
      );
      setNetworkIssue(
        !navigator.onLine
          ? "offline"
          : backlogged || (weak && waitedMs > SLOW_REPLY_MS)
            ? "slow"
            : null,
      );
    };

    const interval = setInterval(tick, MONITOR_INTERVAL_MS);
    return () => clearInterval(interval);
  }, [status, finishGreeting, stopPlayback]);

  const getUserLevel = useCallback(
    () =>
      mutedRef.current || holdsMic(greetingRef.current)
        ? 0
        : toLevel(readRms(micAnalyserRef.current)),
    [],
  );
  const getAgentLevel = useCallback(
    () => toLevel(readRms(playbackAnalyserRef.current)),
    [],
  );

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
    activity,
    networkIssue,
    greetingHold,
    getUserLevel,
    getAgentLevel,
    muted,
    setMuted,
    start,
    stop,
  };
}
