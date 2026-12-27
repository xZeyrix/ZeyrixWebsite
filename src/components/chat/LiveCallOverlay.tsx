"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { useTranslations, useLocale } from "next-intl";
import { AnimatePresence, motion } from "motion/react";
import { useLiveCall, type LiveCallEndedInfo } from "@/src/hooks/useLiveCall";
import WaveformIcon from "@/src/icons/waveform.svg";
import MicroIcon from "@/src/icons/microphone.svg";
import CloseIcon from "@/src/icons/close.svg";
import PhoneIcon from "@/src/icons/phone.svg";
import { ModeSelector } from "./ModeSelector";
import { WorkModeSelector } from "./WorkModeSelector";
import { LiveModeSwitch } from "./LiveModeSwitch";
import { useLiveMode } from "@/src/hooks/useLiveMode";
import { VoiceWaves } from "./VoiceWaves";

const MOBILE_QUERY = "(max-width: 639px)";

/** Matches Tailwind's `sm` breakpoint: below it the overlay is a bottom sheet. */
function useIsMobile() {
  return useSyncExternalStore(
    (onChange) => {
      const mql = window.matchMedia(MOBILE_QUERY);
      mql.addEventListener("change", onChange);
      return () => mql.removeEventListener("change", onChange);
    },
    () => window.matchMedia(MOBILE_QUERY).matches,
    () => false,
  );
}

/**
 * Backdrop and sheet share one curve and duration, so the dim and the sheet
 * move together (an iOS-style sheet curve: quick start, soft landing).
 */
const SHEET_TRANSITION = { duration: 0.34, ease: [0.32, 0.72, 0, 1] } as const;
const SHEET_EXIT_TRANSITION = { duration: 0.24, ease: [0.4, 0, 1, 1] } as const;
const DESKTOP_BACKDROP_TRANSITION = { duration: 0.25, ease: "easeOut" } as const;

type LiveCallOverlayProps = {
  open: boolean;
  onClose: () => void;
  /** Current chat. Undefined on a new chat, where the call creates one first. */
  chatId?: string;
  /**
   * Creates the chat for a call started from a new chat and switches to it.
   * Resolves with the new chat id; the call then starts for that chat.
   */
  onCreateChat?: () => Promise<string>;
  /** A connected call has ended; the chat shows a card for it. */
  onCallEnded?: (info: LiveCallEndedInfo) => void;
};

export function LiveCallOverlay({
  open,
  onClose,
  chatId,
  onCreateChat,
  onCallEnded,
}: LiveCallOverlayProps) {
  const t = useTranslations("liveCall");
  const locale = useLocale();
  const {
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
  } = useLiveCall({
    chatId: chatId,
    locale: locale,
    onEnded: onCallEnded,
  });
  const listRef = useRef<HTMLDivElement>(null);
  const isMobile = useIsMobile();
  const liveMode = useLiveMode();
  /** The chat for a new-chat call is being created; the call has not started yet. */
  const [preparing, setPreparing] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);

  const thinking = status === "live" && activity === "thinking";
  const speaking = status === "live" && activity === "speaking";

  // Stop only when overlay fully closes — never auto-start
  useEffect(() => {
    if (open) return;
    stop();
  }, [open, stop]);

  useEffect(() => {
    const el = listRef.current;
    if (!el) return;
    el.scrollTop = el.scrollHeight;
  }, [turns, thinking]);

  const inCall = status === "connecting" || status === "live";
  // Once a call has started (or its chat is being created) only the hang-up
  // button ends it: backdrop and close button do nothing until then.
  const locked = inCall || preparing;
  const statusLabel =
    status === "idle"
      ? preparing
        ? t("connecting")
        : t("ready")
      : status === "connecting"
        ? t("connecting")
        : status === "live"
          ? t("live")
          : status === "error"
            ? t("error")
            : t("ended");

  function handleClose() {
    if (locked) return;
    stop();
    onClose();
  }

  async function handleCallToggle() {
    if (inCall) {
      stop();
      return;
    }
    if (preparing) return;

    if (chatId) {
      void start(chatId);
      return;
    }
    if (!onCreateChat) return;

    setCreateError(null);
    setPreparing(true);
    try {
      const newChatId = await onCreateChat();
      setPreparing(false);
      void start(newChatId);
    } catch {
      setPreparing(false);
      setCreateError(t("createFailed"));
    }
  }

  return (
    <AnimatePresence>
      {open && (
        // No opacity animation on the wrapper: backdrop and dialog animate on
        // their own so the dim is never delayed by (or multiplied with) a fade.
        <motion.div className="fixed inset-0 z-100 flex items-end sm:items-center justify-center px-0 sm:px-4">
          <motion.button
            type="button"
            aria-label="Close backdrop"
            className="absolute inset-0 bg-black/60 backdrop-blur-sm"
            initial={{ opacity: 0 }}
            animate={{
              opacity: 1,
              transition: isMobile
                ? SHEET_TRANSITION
                : DESKTOP_BACKDROP_TRANSITION,
            }}
            exit={{
              opacity: 0,
              transition: isMobile
                ? SHEET_EXIT_TRANSITION
                : DESKTOP_BACKDROP_TRANSITION,
            }}
            onClick={() => {
              if (!locked) handleClose();
            }}
          />

          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label={t("title")}
            className="
              relative w-full sm:max-w-md
              rounded-t-3xl sm:rounded-3xl
              border border-border bg-surface/95 shadow-2xl shadow-black/40 light:shadow-black/15
              overflow-hidden flex flex-col
              max-h-[min(92dvh,680px)]
              backdrop-blur-xl
            "
            // Mobile: slide in from / out to the bottom edge, fully opaque.
            // Desktop: unchanged spring with fade + scale.
            initial={
              isMobile
                ? { y: "100%" }
                : { y: 40, opacity: 0, scale: 0.98 }
            }
            animate={
              isMobile
                ? { y: 0, transition: SHEET_TRANSITION }
                : {
                    y: 0,
                    opacity: 1,
                    scale: 1,
                    transition: { type: "spring", stiffness: 380, damping: 32 },
                  }
            }
            exit={
              isMobile
                ? { y: "100%", transition: SHEET_EXIT_TRANSITION }
                : {
                    y: 24,
                    opacity: 0,
                    scale: 0.98,
                    transition: { type: "spring", stiffness: 380, damping: 32 },
                  }
            }
          >
            {/* Header */}
            <div className="flex items-center justify-between px-5 py-4 border-b border-border/80 shrink-0">
              <div className="flex items-center gap-3 min-w-0">
                <div className="size-10 rounded-2xl bg-primary/12 border border-primary/20 flex items-center justify-center shrink-0">
                  <WaveformIcon className="size-5 text-primary" />
                </div>
                <div className="min-w-0">
                  <p className="text-body font-medium text-foreground truncate">
                    {t("title")}
                  </p>
                  <div className="flex items-center gap-2">
                    <span
                      className={`
                        size-1.5 rounded-full shrink-0
                        ${status === "live" ? "bg-primary animate-pulse" : ""}
                        ${status === "connecting" ? "bg-warning animate-pulse" : ""}
                        ${status === "idle" ? "bg-foreground-muted" : ""}
                        ${status === "error" ? "bg-error" : ""}
                        ${status === "ended" ? "bg-foreground-muted" : ""}
                      `}
                    />
                    <p className="text-caption text-foreground-muted">
                      {statusLabel}
                    </p>
                  </div>
                </div>
              </div>
              <div className="relative sm:static flex items-center gap-1 shrink-0">
                {/* Nothing to approve when Chloe only talks */}
                {liveMode === "agent" && (
                  <ModeSelector placement="bottom-right" locked={locked} compact />
                )}
                <WorkModeSelector placement="bottom-right" locked={locked} compact />
                <button
                  type="button"
                  onClick={handleClose}
                  disabled={locked}
                  className="p-2 rounded-xl hover:bg-elevated hover:cursor-pointer transition-colors disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:bg-transparent"
                  aria-label={t("close")}
                >
                  <CloseIcon className="size-4 text-foreground-muted" />
                </button>
              </div>
            </div>

            {/* Body */}
            <div className="px-5 pt-4 pb-4 flex flex-col items-center gap-5 min-h-0 flex-1">
              <LiveModeSwitch locked={locked} />

              {/* Orb: glows while the call is on, sends waves while Chloe talks */}
              <div className="relative size-28 shrink-0 flex items-center justify-center">
                <VoiceWaves getLevel={getAgentLevel} spread={0.7} pulse={0.14}>
                  <div
                    className={`
                      relative size-24 rounded-full flex items-center justify-center
                      border transition-[background-color,border-color,box-shadow] duration-300
                      ${status === "live" ? "bg-primary/15 border-primary/40 shadow-[0_0_36px_-6px] shadow-primary/45" : "bg-elevated border-border"}
                    `}
                  >
                    <WaveformIcon
                      className={`size-10 transition-colors ${
                        status === "live"
                          ? "text-primary"
                          : "text-foreground-muted"
                      }`}
                    />
                  </div>
                </VoiceWaves>
                {thinking && (
                  <span
                    aria-hidden
                    className="absolute inset-1 rounded-full border-2 border-transparent border-t-primary border-r-primary/40 animate-spin motion-reduce:animate-none"
                  />
                )}
              </div>

              <p
                aria-live="polite"
                className="text-body-sm text-foreground-muted text-center max-w-[16rem]"
              >
                {createError
                  ? createError
                  : status === "idle"
                    ? preparing
                      ? t("connecting")
                      : t("tapToCall")
                    : status === "live"
                      ? greetingHold
                        ? t("greetingHold")
                        : thinking
                        ? t("thinking")
                        : speaking
                          ? t("speaking")
                          : muted
                            ? t("mutedHint")
                            : t("listening")
                      : status === "connecting"
                        ? t("connecting")
                        : status === "ended"
                          ? t("endedHint")
                          : error
                            ? error
                            : t("error")}
              </p>

              {status === "live" && networkIssue && (
                <p
                  role="status"
                  className="w-full rounded-xl border border-warning/40 bg-warning/10 px-3 py-2 text-caption text-center text-warning"
                >
                  {networkIssue === "offline" ? t("offline") : t("slowNetwork")}
                </p>
              )}

              {/* Transcript history */}
              <div
                ref={listRef}
                className="w-full flex-1 min-h-28 max-h-52 overflow-y-auto space-y-2 pr-0.5"
              >
                <AnimatePresence initial={false}>
                  {turns.map((turn) => (
                    <motion.div
                      key={turn.id}
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.18 }}
                      className={`
                        rounded-2xl px-3.5 py-2.5
                        ${
                          turn.role === "user"
                            ? "bg-elevated border border-border/60"
                            : "bg-primary/10 border border-primary/15"
                        }
                      `}
                    >
                      <p
                        className={`text-caption mb-1 ${
                          turn.role === "user"
                            ? "text-foreground-muted"
                            : "text-primary"
                        }`}
                      >
                        {turn.role === "user" ? t("you") : t("agent")}
                      </p>
                      <p
                        className={`text-body-sm whitespace-pre-wrap leading-relaxed ${
                          turn.role === "user"
                            ? "text-foreground-secondary"
                            : "text-foreground"
                        }`}
                      >
                        {turn.text}
                      </p>
                    </motion.div>
                  ))}
                </AnimatePresence>

                {thinking && (
                  <div
                    aria-hidden
                    className="w-fit flex gap-1 rounded-2xl px-3.5 py-3 bg-primary/10 border border-primary/15"
                  >
                    {[0, 150, 300].map((delay) => (
                      <span
                        key={delay}
                        style={{ animationDelay: `${delay}ms` }}
                        className="size-1.5 rounded-full bg-primary animate-bounce motion-reduce:animate-none"
                      />
                    ))}
                  </div>
                )}

                {error && status === "error" && (
                  <p className="text-center text-body-sm text-error px-2">
                    {error === "NO_AVAILABLE_MODEL" ? t("noAvailableModel") : error}
                  </p>
                )}
              </div>
            </div>

            {/* Controls */}
            <div className="px-5 pb-6 pt-4 flex items-center justify-center gap-5 shrink-0 overflow-hidden border-t border-border/60 bg-background/40">
              {/* Mute — only meaningful while in call; waves follow the user's voice */}
              <VoiceWaves getLevel={getUserLevel} spread={0.9}>
                <button
                  type="button"
                  disabled={!inCall || status === "connecting"}
                  onClick={() => setMuted(!muted)}
                  aria-pressed={muted}
                  aria-label={muted ? t("unmute") : t("mute")}
                  className={`
                    size-12 rounded-full flex items-center justify-center
                    border transition-all duration-200
                    disabled:opacity-40 disabled:cursor-not-allowed
                    ${
                      muted
                        ? "bg-error/15 border-error/40 text-error"
                        : "bg-elevated border-border text-foreground-secondary hover:bg-border/80"
                    }
                    ${inCall && status === "live" ? "hover:cursor-pointer" : ""}
                  `}
                >
                  <span className="relative">
                    <MicroIcon className="size-5" />
                    {muted && (
                      <span className="absolute left-1/2 top-1/2 h-0.5 w-6 -translate-x-1/2 -translate-y-1/2 -rotate-45 rounded-full bg-error" />
                    )}
                  </span>
                </button>
              </VoiceWaves>

              {/* Main call / hang up */}
              <button
                type="button"
                disabled={preparing && !inCall}
                onClick={handleCallToggle}
                aria-label={inCall ? t("hangUp") : t("call")}
                className={`
                  size-16 rounded-full flex items-center justify-center
                  transition-all duration-200 shadow-lg
                  disabled:opacity-40 disabled:cursor-not-allowed
                  hover:cursor-pointer
                  ${
                    inCall
                      ? "bg-error hover:bg-error/90 text-white shadow-error/30"
                      : "bg-primary hover:bg-primary-hover text-on-primary shadow-primary/25"
                  }
                `}
              >
                <PhoneIcon
                  className={`size-7 ${inCall ? "rotate-135" : ""} transition-transform duration-300`}
                />
              </button>

              {/* Spacer mirror for visual balance */}
              <div className="size-12" aria-hidden />
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
