"use client";

import { useEffect, useRef, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import GoogleIcon from "@/src/icons/google.svg";
import { finishGoogleAuth, startGoogleAuth, takeGoogleResult } from "@/src/lib/googleAuth";
import { AUTH_BUTTON_CLASS } from "./authButton";
import { useTurnstileReady, type TurnstileController } from "./Turnstile";
import { useBackFromRedirect } from "@/src/hooks/useBackFromRedirect";
import { signInErrorKey } from "@/src/lib/signInError";

interface GoogleLoginButtonProps {
  turnstile: TurnstileController;
  // Links Google to the guest account instead of signing in; the caller then reads the answer itself.
  link?: boolean;
  label?: string;
  onSuccess?: () => void;
}

export default function GoogleLoginButton({ turnstile, link = false, label, onSuccess }: GoogleLoginButtonProps) {
  const t = useTranslations("login");
  const locale = useLocale();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const ready = useTurnstileReady(turnstile);
  const leaving = useRef(false);

  useBackFromRedirect(() => {
    if (!leaving.current) return;
    leaving.current = false;
    setLoading(false);
    setError(t("authCancelled", { name: "Google" }));
  });

  async function start() {
    setLoading(true);
    setError(null);
    try {
      if (await startGoogleAuth(await turnstile.take(), locale, link)) {
        leaving.current = true;
        return;
      }
      setError(t("authFailed", { name: "Google" }));
    } catch {
      setError(t("networkError"));
    }
    setLoading(false);
  }

  async function finish() {
    const result = takeGoogleResult(false);
    if (!result) return;
    setLoading(true);
    try {
      const res = await finishGoogleAuth(result);
      if (res.ok) {
        onSuccess?.();
      } else {
        const key = await signInErrorKey(res);
        setError(key ? t(key) : t("authFailed", { name: "Google" }));
      }
    } catch {
      setError(t("networkError"));
    }
    setLoading(false);
  }

  // Coming back from Google: the answer is in the storage of the tab, which only the browser knows.
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (!link) void finish();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <>
      <button type="button" onClick={() => void start()} disabled={loading || !ready} className={AUTH_BUTTON_CLASS}>
        <GoogleIcon className="size-5" />
        {loading ? t("authInProgress") : (label ?? t("authViaService", { name: "Google" }))}
      </button>
      {error && <p className="text-caption text-error">{error}</p>}
    </>
  );
}
