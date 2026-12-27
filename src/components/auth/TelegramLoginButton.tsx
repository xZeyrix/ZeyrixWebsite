"use client";

import { useEffect, useRef, useState } from "react";
import Script from "next/script";
import TelegramIcon from "@/src/icons/telegram.svg";
import { apiFetch } from "@/src/lib/api";
import { useLocale, useTranslations } from "next-intl";
import { getClientTimezone } from "@/src/lib/timezone";
import { AUTH_BUTTON_CLASS } from "./authButton";
import { useTurnstileReady, type TurnstileController } from "./Turnstile";
import { useBackFromRedirect } from "@/src/hooks/useBackFromRedirect";
import { getDeviceId } from "@/src/lib/deviceId";
import { signInErrorKey } from "@/src/lib/signInError";

declare global {
  interface Window {
    Telegram?: {
      Login: {
        auth: (
          options: { bot_id: string; request_access?: boolean },
          callback: (data: TelegramUser | false) => void,
        ) => void;
      };
      WebApp?: unknown;
    };
  }
}

export interface TelegramUser {
  id: number;
  first_name: string;
  last_name?: string;
  username?: string;
  photo_url?: string;
  auth_date: number;
  hash: string;
}

interface TelegramLoginButtonProps {
  turnstile: TurnstileController;
  onSuccess?: () => void;
  onError?: (message: string) => void;
  // Takes over what is done with the Telegram data (linking a guest account). The caller then also reads the result
  // of the redirect flow, from the address marked with `returnParam`.
  onAuth?: (user: TelegramUser) => Promise<void>;
  returnParam?: string;
  label?: string;
}

const BOT_ID = process.env.NEXT_PUBLIC_TELEGRAM_BOT_ID;

function isTelegramInAppBrowser() {
  if (typeof window === "undefined") return false;
  const ua = navigator.userAgent || "";
  return Boolean(window.Telegram?.WebApp) || /Telegram/i.test(ua);
}

export function readTelegramAuthFromHash(): TelegramUser | null {
  if (typeof window === "undefined") return null;
  const hash = window.location.hash?.replace(/^#/, "");
  if (!hash) return null;

  const params = new URLSearchParams(hash);
  const raw = params.get("tgAuthResult");
  if (!raw) return null;

  try {
    const b64 = raw.replace(/-/g, "+").replace(/_/g, "/");
    const json = atob(b64);
    return JSON.parse(json) as TelegramUser;
  } catch {
    return null;
  }
}

export function clearTelegramAuthHash() {
  if (typeof window === "undefined") return;
  const { pathname, search } = window.location;
  window.history.replaceState(null, "", `${pathname}${search}`);
}

export default function TelegramLoginButton({
  turnstile,
  onSuccess,
  onError,
  onAuth,
  returnParam,
  label,
}: TelegramLoginButtonProps) {
  const [scriptLoaded, setScriptLoaded] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const t = useTranslations("login");
  const locale = useLocale();
  const ready = useTurnstileReady(turnstile);
  const leaving = useRef(false);

  useBackFromRedirect(() => {
    if (!leaving.current) return;
    leaving.current = false;
    setLoading(false);
    setError(t("authCancelled", { name: "Telegram" }));
  });

  async function handleAuth(user: TelegramUser | false) {
    if (!user) {
      const msg = t("authCancelled", { name: "Telegram" });
      setError(msg);
      onError?.(msg);
      setLoading(false);
      return;
    }

    if (onAuth) {
      await onAuth(user);
      setLoading(false);
      return;
    }

    try {
      const turnstileToken = await turnstile.take();
      const deviceId = getDeviceId();
      const res = await apiFetch("/api/auth/telegram", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json", ...(deviceId ? { "X-Device-Id": deviceId } : {}) },
        body: JSON.stringify({
          ...user,
          locale,
          timezone: getClientTimezone(),
          turnstile_token: turnstileToken,
        }),
      });

      if (res.ok) {
        onSuccess?.();
      } else {
        const key = await signInErrorKey(res);
        const msg = key ? t(key) : t("authFailed", { name: "Telegram" });
        setError(msg);
        onError?.(msg);
      }
    } catch {
      const msg = t("networkError");
      setError(msg);
      onError?.(msg);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (onAuth) return;
    const user = readTelegramAuthFromHash();
    if (!user) return;

    clearTelegramAuthHash();
    // The login result comes back in the URL hash, which only the browser knows: it is external state to sync with.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setLoading(true);
    setError(null);
    void handleAuth(user);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function startLoginViaRedirect(botId: string) {
    const origin = window.location.origin;
    const back = new URL(window.location.href.split("#")[0]);
    if (returnParam) back.searchParams.set(returnParam, "1");
    const returnTo = back.toString();

    const url = new URL("https://oauth.telegram.org/auth");
    url.searchParams.set("bot_id", botId);
    url.searchParams.set("origin", origin);
    url.searchParams.set("request_access", "write");
    url.searchParams.set("return_to", returnTo);

    leaving.current = true;
    window.location.assign(url.toString());
  }

  function startLogin(botId: string) {
    setLoading(true);
    setError(null);

    if (isTelegramInAppBrowser()) {
      startLoginViaRedirect(botId);
      return;
    }

    if (!window.Telegram?.Login) {
      setError(t("authNotLoaded", { name: "Telegram" }));
      setLoading(false);
      return;
    }

    window.Telegram.Login.auth(
      { bot_id: botId, request_access: true },
      handleAuth,
    );
  }

  return (
    <>
      <Script
        src="https://telegram.org/js/telegram-widget.js?22"
        strategy="afterInteractive"
        onReady={() => setScriptLoaded(true)}
      />

      <button
        onClick={() => BOT_ID && startLogin(BOT_ID)}
        disabled={
          loading ||
          !ready ||
          !BOT_ID ||
          (!isTelegramInAppBrowser() && !scriptLoaded)
        }
        className={AUTH_BUTTON_CLASS}
      >
        <TelegramIcon className="size-5" />
        {loading
          ? t("authInProgress")
          : (label ?? t("authViaService", { name: "Telegram" }))}
      </button>

      {error && <p className="text-caption text-error mt-2">{error}</p>}
    </>
  );
}
