"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import Script from "next/script";
import { useTranslations } from "next-intl";
import { useTheme } from "@/src/hooks/useTheme";

const SITE_KEY = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY!;
const MAX_ATTEMPTS = 3;
// A token lives 300 seconds: it is replaced a minute before that, so the one that is sent is never about to die.
const REFRESH_AFTER_MS = 4 * 60 * 1000;

type Waiter = { resolve: (token: string) => void; reject: (error: Error) => void };

/**
 * The token every way of signing in needs. The widget gets one as soon as it is on the page; `take` hands it out
 * (waiting if it is not there yet) and, a token being good for one request only, starts getting the next one.
 */
export function useTurnstile() {
  // The object lives as long as the component: its functions keep their state between renders.
  const [controller] = useState(() => {
    let token: string | null = null;
    let waiters: Waiter[] = [];
    let reset: (() => void) | null = null;
    const listeners = new Set<() => void>();

    function keep(next: string | null) {
      token = next;
      listeners.forEach((listener) => listener());
    }

    function renew() {
      keep(null);
      reset?.();
    }

    return {
      take(): Promise<string> {
        if (token) {
          const taken = token;
          renew();
          return Promise.resolve(taken);
        }
        return new Promise((resolve, reject) => waiters.push({ resolve, reject }));
      },
      offer(fresh: string) {
        const waiter = waiters.shift();
        if (waiter) {
          waiter.resolve(fresh);
          renew();
        } else {
          keep(fresh);
        }
      },
      renew,
      /** Whether a token is at hand: until then no way of signing in may be offered. */
      isReady: () => token !== null,
      subscribe(listener: () => void) {
        listeners.add(listener);
        return () => {
          listeners.delete(listener);
        };
      },
      attach(resetWidget: () => void) {
        reset = resetWidget;
      },
      /** The widget is gone or gave up: nobody is left to answer those who wait. */
      close() {
        keep(null);
        reset = null;
        waiters.forEach((waiter) => waiter.reject(new Error("turnstile")));
        waiters = [];
      },
    };
  });
  return controller;
}

export type TurnstileController = ReturnType<typeof useTurnstile>;

export function useTurnstileReady(controller: TurnstileController) {
  return useSyncExternalStore(controller.subscribe, controller.isReady, () => false);
}

export default function Turnstile({ controller }: { controller: TurnstileController }) {
  const t = useTranslations("turnstile");
  const theme = useTheme();
  const containerRef = useRef<HTMLDivElement>(null);
  const attemptsRef = useRef(0);
  const [scriptLoaded, setScriptLoaded] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [blocked, setBlocked] = useState(false);

  useEffect(() => {
    if (!scriptLoaded || blocked || !containerRef.current) return;

    let timer: ReturnType<typeof setTimeout> | undefined;
    const widgetId = window.turnstile.render(containerRef.current, {
      sitekey: SITE_KEY,
      theme,
      // The timer below does the refreshing; without this the widget would do it a second time.
      "refresh-expired": "manual",
      callback: (token) => {
        clearTimeout(timer);
        timer = setTimeout(() => controller.renew(), REFRESH_AFTER_MS);
        setErrorMsg(null);
        controller.offer(token);
      },
      // A sleeping tab can miss the timer.
      "expired-callback": () => controller.renew(),
      "error-callback": () => {
        attemptsRef.current += 1;
        if (attemptsRef.current >= MAX_ATTEMPTS) {
          setErrorMsg(t("blocked"));
          setBlocked(true);
          return;
        }
        setErrorMsg(t("attemptsLeft", { message: t("checkFailed"), count: MAX_ATTEMPTS - attemptsRef.current }));
        controller.renew();
      },
    });
    controller.attach(() => {
      clearTimeout(timer);
      window.turnstile.reset(widgetId);
    });

    return () => {
      clearTimeout(timer);
      controller.close();
      window.turnstile.remove(widgetId);
    };
  }, [scriptLoaded, blocked, theme, controller, t]);

  return (
    <div className="flex flex-col items-center">
      <Script
        src="https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit"
        strategy="afterInteractive"
        onReady={() => setScriptLoaded(true)}
      />
      {!blocked && <div ref={containerRef} />}
      {errorMsg && <p className="text-caption text-error mt-2">{errorMsg}</p>}
    </div>
  );
}
