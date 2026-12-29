import { Dispatch, SetStateAction, useCallback, useEffect, useRef, useState } from "react";
import { AccessInfoModalStatus, accessModalFor } from "../components/modals/accessInfo";
import { wsUrl } from "../lib/api";
import { downsample, floatTo16BitPCM } from "../lib/pcm";

/** What WS /ai/transcribe takes. */
const SAMPLE_RATE = 16000;
const MAX_POINTS = 100; // меньше столбиков — спокойнее
const UPDATE_INTERVAL = 150; // мс между обновлениями UI
const SMOOTHING = 0.9; // чем выше — тем плавнее

interface Session {
  ws: WebSocket | null;
  stream: MediaStream;
  audioContext: AudioContext | null;
  /** Said while the socket was still connecting. */
  pending: (ArrayBuffer | string)[];
  stopped: boolean;
}

type ServerMessage =
  | { type: "transcript"; text: string; interim: string }
  | { type: "processing" }
  | { type: "final"; text: string }
  | { type: "error"; error_code: string; status_code: number; detail: string | null };

type MicrophoneError = "denied" | "not-found" | "unavailable" | "server-error" | "forbidden" | null;

function send(session: Session, data: ArrayBuffer | string) {
  if (session.ws?.readyState === WebSocket.OPEN) session.ws.send(data);
  else if (session.ws?.readyState === WebSocket.CONNECTING) session.pending.push(data);
}

function stopCapture(session: Session) {
  session.stream.getTracks().forEach((track) => track.stop());
  session.audioContext?.close().catch(() => {});
  session.audioContext = null;
}

/**
 * Dictation over WS /ai/transcribe. The text arrives while the user speaks when the server has a model that streams,
 * otherwise all at once after the recording is stopped.
 */
export function useVoiceRecorder(setModalState: Dispatch<SetStateAction<AccessInfoModalStatus | null>>) {
  const [isRecording, setIsRecording] = useState(false);
  const [isTranscribing, setIsTranscribing] = useState(false);
  const [microphoneError, setMicrophoneError] = useState<MicrophoneError>(null);
  const [waveform, setWaveform] = useState<number[]>([]);

  const sessionRef = useRef<Session | null>(null);
  const startingRef = useRef(false);
  const mountedRef = useRef(true);
  const animationFrameRef = useRef<number | null>(null);

  const stopAnimation = useCallback(() => {
    if (animationFrameRef.current !== null) {
      cancelAnimationFrame(animationFrameRef.current);
      animationFrameRef.current = null;
    }
    setWaveform([]);
  }, []);

  /** Ends the session, whatever it was doing. */
  const finish = useCallback(() => {
    const session = sessionRef.current;
    if (!session) return;
    sessionRef.current = null;
    stopAnimation();
    stopCapture(session);
    session.ws?.close();
    setIsRecording(false);
    setIsTranscribing(false);
  }, [stopAnimation]);

  const drawVolume = useCallback((analyser: AnalyserNode) => {
    const buffer = new Uint8Array(analyser.fftSize);
    let lastUpdate = 0;
    let lastValue = 0;

    function tick() {
      analyser.getByteTimeDomainData(buffer);

      let sum = 0;
      for (const value of buffer) {
        const normalized = (value - 128) / 128;
        sum += normalized * normalized;
      }
      // усиление тихих звуков
      const level = Math.pow(Math.min(Math.sqrt(sum / buffer.length) * 1.2, 1), 0.8);

      // сглаживание
      const smoothed = lastValue * SMOOTHING + level * (1 - SMOOTHING);
      lastValue = smoothed;

      const now = performance.now();
      if (now - lastUpdate >= UPDATE_INTERVAL) {
        lastUpdate = now;
        setWaveform((prev) => [...prev, smoothed].slice(-MAX_POINTS));
      }

      animationFrameRef.current = requestAnimationFrame(tick);
    }

    tick();
  }, []);

  useEffect(() => {
    let permissionStatus: PermissionStatus | null = null;

    const handleDeviceChange = async () => {
      try {
        const devices = await navigator.mediaDevices.enumerateDevices();

        const hasMicrophone = devices.some(
          (device) => device.kind === "audioinput"
        );

        if (hasMicrophone) {
          setMicrophoneError(null);
        }
      } catch {
        // Ignore
      }
    };

    const handlePermissionChange = () => {
      if (permissionStatus?.state === "granted") {
        setMicrophoneError(null);
      }
    };

    const setup = async () => {
      navigator.mediaDevices.addEventListener(
        "devicechange",
        handleDeviceChange
      );

      try {
        permissionStatus = await navigator.permissions.query({
          name: "microphone" as PermissionName,
        });

        permissionStatus.addEventListener(
          "change",
          handlePermissionChange
        );
      } catch {
        // Permissions API may not be supported
      }
    };

    setup();

    return () => {
      navigator.mediaDevices.removeEventListener(
        "devicechange",
        handleDeviceChange
      );

      permissionStatus?.removeEventListener(
        "change",
        handlePermissionChange
      );
    };
  }, []);

  /** `onText` gets the whole transcript so far, every time it changes. */
  const startRecording = useCallback(async (onText: (text: string) => void) => {
    if (startingRef.current || sessionRef.current) return;
    startingRef.current = true;

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true },
      });
      if (!mountedRef.current) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }
      setMicrophoneError(null);

      const session: Session = { ws: null, stream, audioContext: null, pending: [], stopped: false };
      sessionRef.current = session;

      const audioContext = new AudioContext();
      session.audioContext = audioContext;
      const source = audioContext.createMediaStreamSource(stream);
      const analyser = audioContext.createAnalyser();
      analyser.fftSize = 1024;
      source.connect(analyser);

      const ws = new WebSocket(wsUrl("/ai/transcribe"));
      session.ws = ws;

      ws.onopen = () => {
        session.pending.splice(0).forEach((data) => ws.send(data));
      };

      ws.onmessage = (event) => {
        if (sessionRef.current !== session) return;
        const message: ServerMessage = JSON.parse(event.data as string);

        if (message.type === "transcript") {
          onText(`${message.text} ${message.interim}`.trim());
        } else if (message.type === "final") {
          onText(message.text);
          finish();
        } else if (message.type === "error") {
          const accessModal = accessModalFor(message.error_code, message.detail);
          if (accessModal) setModalState(accessModal);

          if (message.status_code === 401) setMicrophoneError("forbidden");
          // Credits, limits and a busy service: the modal has said it already.
          else if (![402, 429, 503].includes(message.status_code)) setMicrophoneError("server-error");
          finish();
        }
      };

      // Closed before the result: the connection was lost or refused.
      ws.onclose = () => {
        if (sessionRef.current !== session) return;
        setMicrophoneError("server-error");
        finish();
      };

      const processor = audioContext.createScriptProcessor(4096, 1, 1);
      // Silent gain so the processor graph stays alive without ear feedback
      const silentGain = audioContext.createGain();
      silentGain.gain.value = 0;

      processor.onaudioprocess = (event) => {
        if (sessionRef.current !== session || session.stopped) return;
        const input = event.inputBuffer.getChannelData(0);
        send(session, floatTo16BitPCM(downsample(input, audioContext.sampleRate, SAMPLE_RATE)));
      };

      source.connect(processor);
      processor.connect(silentGain);
      silentGain.connect(audioContext.destination);

      setIsRecording(true);
      drawVolume(analyser);
    } catch (error) {
      finish();
      if (error instanceof DOMException) {
        if (error.name === "NotAllowedError") {
          setMicrophoneError("denied");
        } else if (error.name === "NotFoundError") {
          setMicrophoneError("not-found");
        } else if (error.name === "NotReadableError") {
          setMicrophoneError("unavailable");
        }
      }
    } finally {
      startingRef.current = false;
    }
  }, [drawVolume, finish, setModalState]);

  /** `aborted` drops the recording; otherwise the server is told it is over and sends the rest of the text. */
  const stopRecording = useCallback((aborted: boolean) => {
    const session = sessionRef.current;
    if (!session) return;

    if (aborted) {
      send(session, JSON.stringify({ type: "cancel" }));
      finish();
      return;
    }
    if (session.stopped) return;

    session.stopped = true;
    send(session, JSON.stringify({ type: "stop" }));
    stopCapture(session);
    stopAnimation();
    setIsTranscribing(true);
  }, [finish, stopAnimation]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      finish();
    };
  }, [finish]);

  return {
    isRecording,
    isTranscribing,
    waveform,
    startRecording,
    stopRecording,
    microphoneError,
    setMicrophoneError,
  };
}
