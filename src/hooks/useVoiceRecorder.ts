import { useCallback, useEffect, useRef, useState } from "react";

interface UseVoiceRecorderOptions {
  onRecordingFinished?: (blob: Blob) => void | Promise<void>;
}

export function useVoiceRecorder({
  onRecordingFinished,
}: UseVoiceRecorderOptions = {}) {
  const [isRecording, setIsRecording] = useState(false);
  const [isTranscribing, setIsTranscribing] = useState(false);
  const isRecordingAbortedRef = useRef(false);
  
  const [microphoneError, setMicrophoneError] = useState<
    "denied" | "not-found" | "unavailable" | "server-error" | "forbidden" | null
  >(null);

  const [waveform, setWaveform] = useState<number[]>([]);
  const MAX_POINTS = 100; // меньше столбиков — спокойнее
  const UPDATE_INTERVAL = 150; // мс между обновлениями UI
  const SMOOTHING = 0.9; // чем выше — тем плавнее

  const lastUpdateRef = useRef(0);
  const lastValueRef = useRef(0);

  const streamRef = useRef<MediaStream | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const audioContextRef = useRef<AudioContext | null>(null);

  const chunksRef = useRef<Blob[]>([]);
  const animationFrameRef = useRef<number | null>(null);

  const stopAnimation = useCallback(() => {
    if (animationFrameRef.current !== null) {
      cancelAnimationFrame(animationFrameRef.current);
      animationFrameRef.current = null;
    }
  }, []);

  const cleanup = useCallback(async () => {
    stopAnimation();

    streamRef.current?.getTracks().forEach((track) => track.stop());

    if (audioContextRef.current) {
      await audioContextRef.current.close();
    }

    streamRef.current = null;
    recorderRef.current = null;
    analyserRef.current = null;
    audioContextRef.current = null;

    setWaveform([]);
  }, [stopAnimation]);

  const updateVolume = useCallback(() => {
    // A declaration of its own, so that the frame can ask for the next frame of itself.
    function tick() {
    const analyser = analyserRef.current;
    if (!analyser) return;

    const buffer = new Uint8Array(analyser.fftSize);
    analyser.getByteTimeDomainData(buffer);

    let sum = 0;
    for (const value of buffer) {
      const normalized = (value - 128) / 128;
      sum += normalized * normalized;
    }
    const rms = Math.sqrt(sum / buffer.length);

    // усиление тихих звуков
    let level = Math.min(rms * 1.2, 1);
    level = Math.pow(level, 0.8);

    // сглаживание
    const smoothed = lastValueRef.current * SMOOTHING + level * (1 - SMOOTHING);
    lastValueRef.current = smoothed;

    const now = performance.now();

    if (now - lastUpdateRef.current >= UPDATE_INTERVAL) {
      lastUpdateRef.current = now;

      setWaveform((prev) => {
        const next = [...prev, smoothed];
        return next.slice(-MAX_POINTS);
      });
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

  const startRecording = useCallback(async () => {
    if (isRecording) return;

    isRecordingAbortedRef.current = false;

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: true,
      });
      setMicrophoneError(null);

      const audioContext = new AudioContext();
      const source = audioContext.createMediaStreamSource(stream);
      const analyser = audioContext.createAnalyser();

      analyser.fftSize = 1024;

      source.connect(analyser);

      const recorder = new MediaRecorder(stream);

      chunksRef.current = [];

      recorder.ondataavailable = (event) => {
        if (event.data.size > 0) {
          chunksRef.current.push(event.data);
        }
      };

      recorder.onstop = async () => {
        const blob = new Blob(chunksRef.current, {
          type: recorder.mimeType,
        });

        if (!isRecordingAbortedRef.current) {
          setIsTranscribing(true);

          try {
            await onRecordingFinished?.(blob);
          } catch (error) {
            if (error instanceof Error && error.message === "401") {
              setMicrophoneError("forbidden");
            } else if (error instanceof Error && ["402", "429", "503"].includes(error.message)) {
              // Credits, limits and a busy service: the modal has said it already.
              setMicrophoneError(null);
            } else {
              setMicrophoneError("server-error");
            }
          }

          setIsTranscribing(false);
        }

        isRecordingAbortedRef.current = false;

        await cleanup();

        setIsRecording(false);
      };

      streamRef.current = stream;
      recorderRef.current = recorder;
      analyserRef.current = analyser;
      audioContextRef.current = audioContext;

      recorder.start();

      setIsRecording(true);

      updateVolume();

    } catch (error) {
      if (error instanceof DOMException) {
        if (error.name === "NotAllowedError") {
          setMicrophoneError("denied");
        } else if (error.name === "NotFoundError") {
          setMicrophoneError("not-found");
        } else if (error.name === "NotReadableError") {
          setMicrophoneError("unavailable");
        }
      }

      return;
    }
  }, [isRecording, onRecordingFinished, updateVolume, cleanup]);

  const stopRecording = useCallback((aborted: boolean) => {
    isRecordingAbortedRef.current = aborted;
    recorderRef.current?.stop();
  }, []);

  useEffect(() => {
    return () => {
      cleanup();
    };
  }, [cleanup]);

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
