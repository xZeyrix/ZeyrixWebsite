"use client";
import { Message, Attachment, TimelineItem } from "@/src/types/chat";
import { useConnection } from "../auth/ConnectionContext";
import { MessageBubble } from "./MessageBubble";
import { LiveSessionCard } from "./LiveSessionCard";
import MainLogo from "@/public/icons/logoMain.svg";
import {
  useRef,
  useLayoutEffect,
  useEffect,
  useState,
  useCallback,
} from "react";
import { useTranslations } from "next-intl";
import { SetStateAction, Dispatch, ReactNode } from "react";

/** Keep this much space above the first line of the streaming answer. */
const ANSWER_TOP_MARGIN = 12;
/** Scrolling back within this distance of the bottom resumes auto-scroll. */
const REATTACH_DISTANCE = 24;

type ChatAreaProps = {
  chatId?: string;
  loading: boolean;
  messages: Message[];
  /** Ordered mix of messages + live sessions; falls back to messages */
  timeline?: TimelineItem[];
  error: string | null;
  compactEmptyState?: boolean;
  applyToolUse: (
    requestId: string,
    action: "confirm" | "reject",
  ) => Promise<void>;
  retrySendMessage: (
    id: string,
    prompt: string,
    attachments: Attachment[],
    deleteFromLocal: boolean,
  ) => void;
  closeToBottom: boolean;
  shouldScroll: boolean;
  setCloseToBottom: Dispatch<SetStateAction<boolean>>;
  setShouldScroll: Dispatch<SetStateAction<boolean>>;
  reloadMessages: () => void;
  /** Rendered (centered) instead of the list while there are no items. */
  emptyState?: ReactNode;
  /** Show the start time above agent messages (scheduled task executions). */
  showRunTime?: boolean;
};

export function ChatArea({
  loading,
  messages,
  timeline,
  compactEmptyState,
  chatId,
  applyToolUse,
  error,
  retrySendMessage,
  shouldScroll,
  setCloseToBottom,
  setShouldScroll,
  reloadMessages,
  emptyState,
  showRunTime,
}: ChatAreaProps) {
  const t = useTranslations("chatArea");

  const { state } = useConnection();
  const isConnectionLoading = state !== "ready";
  
  const containerRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const bottomRef = useRef<HTMLDivElement>(null);
  const prevChatIdRef = useRef<string | undefined>(undefined);
  const prevUserCountRef = useRef(0);

  /** The user wants the view to follow the active agent message. */
  const attachedRef = useRef(true);
  /** A finger is on the screen: never fight the user's own scrolling. */
  const touchingRef = useRef(false);
  const followRafRef = useRef<number | null>(null);
  /** True while the last timeline item is a running agent message / live session. */
  const followActiveRef = useRef(false);

  const pendingInstantScrollRef = useRef(false);
  const [isSettling, setIsSettling] = useState(false);
  const [isVisible, setIsVisible] = useState(true);

  const items: TimelineItem[] =
    timeline && timeline.length > 0
      ? timeline
      : messages.map((m) => ({ ...m, kind: "message" as const }));

  const showLoading = isConnectionLoading || loading;
  const showEmptyState =
    !showLoading && items.length === 0 && compactEmptyState;
  const showMessages = !showLoading && !showEmptyState;
  const showCustomEmpty =
    showMessages && items.length === 0 && !error && Boolean(emptyState);
  /** The scrollable list is actually mounted. */
  const listMounted = showMessages && !showCustomEmpty;

  const lastItem = items.at(-1);
  const followActive = Boolean(
    lastItem &&
      (lastItem.kind === "live_session"
        ? lastItem.status === "active"
        : lastItem.role === "assistant" &&
          (lastItem.status === "pending" ||
            lastItem.status === "approval_required")),
  );
  useLayoutEffect(() => {
    followActiveRef.current = followActive;
  }, [followActive]);

  /** Keep the parent's "scroll to bottom" button state in sync with reality. */
  const syncCloseToBottom = useCallback(() => {
    const container = containerRef.current;
    if (!container) return;
    const distanceFromBottom =
      container.scrollHeight - container.scrollTop - container.clientHeight;
    setCloseToBottom(distanceFromBottom < 150);
  }, [setCloseToBottom]);

  // The button state lives in the parent and outlives this component: reset it
  // when this chat goes away so it never leaks into the next one.
  useEffect(() => {
    return () => setCloseToBottom(true);
  }, [setCloseToBottom]);

  /**
   * Smoothly glide towards the follow target (never upwards). The target is the
   * bottom of the chat, but capped so the top of the answer text currently being
   * streamed never leaves the screen: long answers stay readable from their start.
   */
  const requestFollow = useCallback(() => {
    if (followRafRef.current != null) return;

    const step = () => {
      followRafRef.current = null;
      const container = containerRef.current;
      if (
        !container ||
        !attachedRef.current ||
        !followActiveRef.current ||
        touchingRef.current ||
        pendingInstantScrollRef.current
      ) {
        return;
      }

      const maxTop = container.scrollHeight - container.clientHeight;
      let target = maxTop;

      const lastEl = bottomRef.current?.previousElementSibling;
      const answer =
        lastEl?.querySelector<HTMLElement>("[data-stream-block]") ??
        lastEl?.querySelector<HTMLElement>("[data-answer]");
      if (answer) {
        const answerTop =
          answer.getBoundingClientRect().top -
          container.getBoundingClientRect().top +
          container.scrollTop;
        target = Math.min(target, answerTop - ANSWER_TOP_MARGIN);
      }

      target = Math.floor(target);
      const diff = target - container.scrollTop;
      if (diff <= 0) return;

      const reduceMotion = window.matchMedia(
        "(prefers-reduced-motion: reduce)",
      ).matches;
      const move = reduceMotion ? diff : Math.ceil(diff * 0.2);
      container.scrollTop += move;

      followRafRef.current = requestAnimationFrame(step);
    };

    followRafRef.current = requestAnimationFrame(step);
  }, []);

  useEffect(() => {
    return () => {
      if (followRafRef.current != null) {
        cancelAnimationFrame(followRafRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (shouldScroll) {
      // Explicit "scroll to bottom" request (button / retry): resume following.
      attachedRef.current = true;
      bottomRef.current?.scrollIntoView({
        behavior: "smooth",
        block: "end",
      });

      setShouldScroll(false);
    }
  }, [shouldScroll, setShouldScroll]);

  // Track user intent: any upward gesture detaches auto-scroll, scrolling back
  // to the bottom re-attaches it.
  useEffect(() => {
    if (!listMounted) {
      setCloseToBottom(true);
      return;
    }
    const container = containerRef.current;
    if (!container) return;

    let lastTop = container.scrollTop;
    let touchY = 0;

    const detach = () => {
      attachedRef.current = false;
    };

    const handleScroll = () => {
      const { scrollTop, scrollHeight, clientHeight } = container;
      const distanceFromBottom = scrollHeight - scrollTop - clientHeight;

      if (distanceFromBottom < REATTACH_DISTANCE && scrollTop >= lastTop) {
        attachedRef.current = true;
      }
      lastTop = scrollTop;

      syncCloseToBottom();
    };

    const handleWheel = (e: WheelEvent) => {
      if (e.deltaY < 0) detach();
    };

    const handleTouchStart = (e: TouchEvent) => {
      touchingRef.current = true;
      touchY = e.touches[0]?.clientY ?? 0;
    };

    const handleTouchMove = (e: TouchEvent) => {
      const y = e.touches[0]?.clientY ?? touchY;
      // Finger moving down = content scrolling up.
      if (y - touchY > 4) detach();
      touchY = y;
    };

    const handleTouchEnd = () => {
      touchingRef.current = false;
    };

    // Clicking the scrollbar itself (target is the container, not its content).
    const handlePointerDown = (e: PointerEvent) => {
      if (e.pointerType === "mouse" && e.target === container) detach();
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "PageUp" && e.key !== "Home" && e.key !== "ArrowUp") return;
      const el = e.target as HTMLElement | null;
      if (el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName))) {
        return;
      }
      detach();
    };

    container.addEventListener("scroll", handleScroll, { passive: true });
    container.addEventListener("wheel", handleWheel, { passive: true });
    container.addEventListener("touchstart", handleTouchStart, { passive: true });
    container.addEventListener("touchmove", handleTouchMove, { passive: true });
    container.addEventListener("touchend", handleTouchEnd, { passive: true });
    container.addEventListener("touchcancel", handleTouchEnd, { passive: true });
    container.addEventListener("pointerdown", handlePointerDown);
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      container.removeEventListener("scroll", handleScroll);
      container.removeEventListener("wheel", handleWheel);
      container.removeEventListener("touchstart", handleTouchStart);
      container.removeEventListener("touchmove", handleTouchMove);
      container.removeEventListener("touchend", handleTouchEnd);
      container.removeEventListener("touchcancel", handleTouchEnd);
      container.removeEventListener("pointerdown", handlePointerDown);
      window.removeEventListener("keydown", handleKeyDown);
      touchingRef.current = false;
    };
  }, [listMounted, chatId, syncCloseToBottom, setCloseToBottom]);

  useLayoutEffect(() => {
    if (prevChatIdRef.current === chatId) return;
    prevChatIdRef.current = chatId;
    prevUserCountRef.current = 0;
    attachedRef.current = true;
    pendingInstantScrollRef.current = true;

    setIsSettling(true);
    setIsVisible(false);
  }, [chatId]);

  useLayoutEffect(() => {
    if (!listMounted) return;
    const container = containerRef.current;
    if (!container) return;

    const userCount = items.filter(
      (i) => i.kind !== "live_session" && i.role === "user",
    ).length;
    const prevUserCount = prevUserCountRef.current;
    prevUserCountRef.current = userCount;

    if (pendingInstantScrollRef.current) {
      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          if (!containerRef.current) return;

          containerRef.current.scrollTop = containerRef.current.scrollHeight;
          pendingInstantScrollRef.current = false;
          setIsSettling(false);
          syncCloseToBottom();

          requestAnimationFrame(() => {
            setIsVisible(true);
          });
        });
      });
      return;
    }

    // The user just sent a new message (it is at the very end of the timeline):
    // jump to it and start following the upcoming answer.
    const lastUserIndex = items.findLastIndex(
      (i) => i.kind !== "live_session" && i.role === "user",
    );
    if (userCount > prevUserCount && lastUserIndex >= items.length - 2) {
      attachedRef.current = true;
      bottomRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
      return;
    }

    // Only the active (last) agent message drives auto-scroll.
    requestFollow();
  }, [items, listMounted, chatId, requestFollow, syncCloseToBottom]);

  // Streaming text / steps grow the content without necessarily producing a new
  // `items` identity per frame; follow those height changes too.
  useEffect(() => {
    if (!listMounted) return;
    const content = contentRef.current;
    if (!content) return;

    const ro = new ResizeObserver(() => {
      requestFollow();
      syncCloseToBottom();
    });
    ro.observe(content);
    if (containerRef.current) ro.observe(containerRef.current);
    return () => ro.disconnect();
  }, [listMounted, chatId, requestFollow, syncCloseToBottom]);

  const emptyTitles = [
    t("title1"),
    t("title2"),
    t("title3"),
    t("title4"),
    t("title5"),
    t("title6"),
  ];
  // One title is picked when the chat opens and stays while it is shown.
  const [emptyTitleIndex] = useState(() =>
    Math.floor(Math.random() * emptyTitles.length),
  );

  if (showLoading && compactEmptyState) {
    return (
      <div
        className="w-full min-h-[clamp(3rem,8vw,4.5rem)]"
        aria-hidden
      />
    );
  }

  if (showLoading) {
    return (
      <div className="w-full h-full overflow-y-auto px-6 py-6">
        <div className="mx-auto flex max-w-190 flex-col gap-6">
          {[0, 1, 2].map((item) => (
            <div
              key={item}
              className={`flex ${item % 2 === 0 ? "justify-start" : "justify-end"}`}
            >
              <div
                className={`relative h-16 w-2/3 overflow-hidden rounded-2xl bg-surface ${
                  item % 2 === 0 ? "rounded-tl-sm" : "rounded-tr-sm"
                }`}
              >
                <div className="absolute inset-0 animate-shimmer bg-linear-to-r from-transparent via-foreground/10 to-transparent" />
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (showCustomEmpty) {
    return (
      <div className="flex h-full w-full items-center justify-center px-6">
        {emptyState}
      </div>
    );
  }

  if (showEmptyState) {
    return (
      <h1 className="font-display-ru text-display text-foreground-secondary text-[clamp(2rem,5vw,3rem)] text-center px-6 max-w-[95vw]">
        <MainLogo className="inline-block text-[clamp(2rem,5vw,3rem)] shrink-0 text-primary mr-3 align-middle" />
        {emptyTitles[emptyTitleIndex]}
      </h1>
    );
  }

  const handleTryAgain = () => {
    pendingInstantScrollRef.current = true;
    attachedRef.current = true;
    setIsSettling(true);
    setIsVisible(false);
    reloadMessages();
  };

  return (
    <div
      ref={containerRef}
      key={chatId}
      className="w-full h-full px-6 overflow-y-auto pt-3 pb-0 overflow-x-hidden"
      style={{
        opacity: isVisible ? 1 : 0,
        transition: isSettling ? "none" : "opacity 90ms ease-out",
        scrollbarGutter: "stable",
      }}
    >
      <div className="flex justify-center">
        <div
          ref={contentRef}
          className="max-w-190 w-full flex flex-col gap-3 pt-3 pb-1"
        >
          {items.map((item) => {
            if (item.kind === "live_session") {
              return (
                <LiveSessionCard
                  key={item.id}
                  session={item}
                  applyToolUse={applyToolUse}
                />
              );
            }
            return (
              <MessageBubble
                key={item.id}
                {...item}
                applyToolUse={applyToolUse}
                retrySendMessage={retrySendMessage}
                setShouldScroll={setShouldScroll}
                showRunTime={showRunTime}
              />
            );
          })}
          {/* -mt-3 cancels the flex gap so this sentinel adds no extra space */}
          <div ref={bottomRef} className="-mt-3" />
        </div>
      </div>

      {items.length === 0 && error && (
        <div className="flex flex-col gap-5 justify-center items-center min-h-[calc(100%-1.5rem)] min-w-0">
          <div className="flex flex-col gap-2 items-center">
            <h3 className="text-foreground text-h3">{t("failedTitle")}</h3>
            <p className="text-foreground-secondary text-body text-center">{t("failedDescription")}</p>
          </div>

          <button 
            className="bg-primary rounded-lg px-5 py-3 text-on-primary hover:cursor-pointer hover:bg-primary-hover"
            onClick={handleTryAgain}
          >
            {t("tryAgainButton")}
          </button>
        </div>
      )}
    </div>
  );
}
