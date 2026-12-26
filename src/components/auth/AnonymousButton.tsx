"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { apiFetch } from "@/src/lib/api";
import { getDeviceId } from "@/src/lib/deviceId";
import { useTurnstileReady, type TurnstileController } from "./Turnstile";

export default function AnonymousButton({
  turnstile,
  onSuccess,
}: {
  turnstile: TurnstileController;
  onSuccess: () => void;
}) {
  const t = useTranslations("login");
  const errors = useTranslations("turnstile");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const ready = useTurnstileReady(turnstile);

  async function createAccount() {
    setLoading(true);
    setError(null);
    try {
      const token = await turnstile.take();
      const deviceId = getDeviceId();
      const res = await apiFetch("/api/auth/create_account", {
        method: "POST",
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
          ...(deviceId ? { "X-Device-Id": deviceId } : {}),
        },
        body: JSON.stringify({ token }),
      });
      if (res.ok) {
        onSuccess();
        return;
      }
      const code = await res.json().then((body) => body?.code).catch(() => null);
      if (code === "SIGN_IN_REQUIRED") setError(errors("signInRequired"));
      else if (code === "RATE_LIMIT") setError(errors("rateLimit"));
      else if (code === "GUEST_ACCESS_DISABLED") setError(errors("guestsDisabled"));
      else setError(errors("failed"));
    } catch {
      setError(errors("networkError"));
    }
    setLoading(false);
  }

  return (
    <>
      <button
        type="button"
        onClick={() => void createAccount()}
        disabled={loading || !ready}
        className="flex w-full items-center justify-center rounded-xl border border-border px-5 py-3 text-btn text-foreground-secondary transition-colors hover:bg-elevated hover:text-foreground hover:cursor-pointer disabled:cursor-not-allowed disabled:opacity-50"
      >
        {loading ? t("wait") : t("continueAnonymously")}
      </button>
      {error && <p className="text-caption text-error">{error}</p>}
    </>
  );
}
