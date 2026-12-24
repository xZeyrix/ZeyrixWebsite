"use client";

import { useEffect, useRef, useState } from "react";
import Script from "next/script";
import { useTranslations } from "next-intl";
import { apiFetch } from "@/src/lib/api";
import { getDeviceId } from "@/src/lib/deviceId";
import { useLatest } from "@/src/hooks/useLatest";

const SITE_KEY = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY!;
const MAX_ATTEMPTS = 3;

interface TurnstileWidgetProps {
  onSuccess: () => void;
}

export default function TurnstileWidget({ onSuccess }: TurnstileWidgetProps) {
  const t = useTranslations("turnstile");
  const containerRef = useRef<HTMLDivElement>(null);
  const widgetIdRef = useRef<string | null>(null);
  const attemptsRef = useRef(0);
  const [scriptLoaded, setScriptLoaded] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [blocked, setBlocked] = useState(false);
  // The widget lives longer than a render: it has to call the handler of the latest one
  const handleTokenRef = useLatest(handleToken);

  useEffect(() => {
    if (
      !scriptLoaded ||
      !containerRef.current ||
      widgetIdRef.current ||
      blocked
    )
      return;

    widgetIdRef.current = window.turnstile.render(containerRef.current, {
      sitekey: SITE_KEY,
      theme: "dark",
      callback: async (token) => {
        await handleTokenRef.current(token);
      },
      "expired-callback": () => {
        if (widgetIdRef.current) window.turnstile.reset(widgetIdRef.current);
      },
      "error-callback": () => {
        registerFailure(t("checkFailed"));
      },
    });

    return () => {
      if (widgetIdRef.current) window.turnstile.remove(widgetIdRef.current);
      widgetIdRef.current = null;
    };
  }, [scriptLoaded, blocked, handleTokenRef]);

  // Trying again would not help: the widget goes away and the reason stays.
  function block(message: string) {
    setErrorMsg(message);
    setBlocked(true);
    if (widgetIdRef.current) {
      window.turnstile.remove(widgetIdRef.current);
      widgetIdRef.current = null;
    }
  }

  function registerFailure(message: string) {
    attemptsRef.current += 1;

    if (attemptsRef.current >= MAX_ATTEMPTS) {
      block(t("blocked"));
      return;
    }

    setErrorMsg(t("attemptsLeft", { message, count: MAX_ATTEMPTS - attemptsRef.current }));
    if (widgetIdRef.current) window.turnstile.reset(widgetIdRef.current);
  }

  async function handleToken(token: string) {
    let res: Response;
    const deviceId = getDeviceId();
    try {
      res = await apiFetch("/api/auth/create_account", {
        method: "POST",
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
          ...(deviceId ? { "X-Device-Id": deviceId } : {}),
        },
        body: JSON.stringify({ token }),
      });
    } catch {
      registerFailure(t("networkError"));
      return;
    }

    if (res.status === 200) {
      onSuccess();
      return;
    }

    const code = await res.json().then((body) => body?.code).catch(() => null);
    if (code === "SIGN_IN_REQUIRED") {
      block(t("signInRequired"));
    } else if (code === "RATE_LIMIT") {
      block(t("rateLimit"));
    } else {
      registerFailure(t("failed"));
    }
  }

  return (
    <>
      <Script
        src="https://challenges.cloudflare.com/turnstile/v0/api.js"
        async
        defer
        onLoad={() => setScriptLoaded(true)}
      />
      {!blocked && <div ref={containerRef} />}
      {errorMsg && <p className="text-caption text-error mt-2">{errorMsg}</p>}
    </>
  );
}
