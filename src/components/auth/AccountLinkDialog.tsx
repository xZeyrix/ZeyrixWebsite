"use client";

import { useEffect, useRef, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import TelegramLoginButton, {
  clearTelegramAuthHash,
  readTelegramAuthFromHash,
  type TelegramUser,
} from "./TelegramLoginButton";
import GoogleLoginButton from "./GoogleLoginButton";
import Turnstile, { useTurnstile, useTurnstileReady } from "./Turnstile";
import { useConnection } from "./ConnectionContext";
import { apiFetch } from "@/src/lib/api";
import { getClientTimezone } from "@/src/lib/timezone";
import { finishGoogleAuth, takeGoogleResult, type GoogleResult } from "@/src/lib/googleAuth";
import { useAuthOptions } from "@/src/hooks/useAuthOptions";

// Marks the address Telegram sends the user back to (the redirect flow), so that the result is used to link the guest
// account and not to sign in.
const LINK_PARAM = "tgLink";

// What the confirmation of a merge is made with: the account to move into already exists.
type Existing = { telegram: TelegramUser } | { mergeToken: string };

// A guest adds Telegram or Google to their account and keeps their chats. When the other account already exists, the
// guest is asked whether to move everything into it.
export default function AccountLinkDialog() {
  const { anonymous, linkOpen, setLinkOpen } = useConnection();
  const t = useTranslations("accountLink");
  const locale = useLocale();
  const options = useAuthOptions();
  const turnstile = useTurnstile();
  const turnstileReady = useTurnstileReady(turnstile);
  const returnedTelegram = useRef<TelegramUser | null>(null);
  const returnedGoogle = useRef<GoogleResult | null>(null);
  const [existing, setExisting] = useState<Existing | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function send(request: () => Promise<Response>, onExists: (body: { mergeToken?: string }) => Existing) {
    setBusy(true);
    setError(null);
    try {
      const res = await request();
      const body = await res.json().catch(() => null);

      if (res.ok && body?.status === "account_exists") {
        setExisting(onExists(body));
        setBusy(false);
      } else if (res.ok) {
        // Everything on the page was loaded for the guest.
        window.location.reload();
      } else {
        const known: Record<string, "busy" | "blocked" | "pendingDeletion"> = {
          ACCOUNT_BUSY: "busy",
          ACCOUNT_BLOCKED: "blocked",
          ACCOUNT_PENDING_DELETION: "pendingDeletion",
        };
        setError(t(known[body?.code] ?? "failed"));
        setBusy(false);
      }
    } catch {
      setError(t("failed"));
      setBusy(false);
    }
  }

  function post(path: string, body: object) {
    return apiFetch(path, {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
  }

  function linkTelegram(user: TelegramUser, merge: boolean) {
    return send(
      async () =>
        post("/api/auth/telegram/link", {
          ...user,
          locale,
          timezone: getClientTimezone(),
          merge,
          turnstile_token: await turnstile.take(),
        }),
      () => ({ telegram: user }),
    );
  }

  function confirmMerge(target: Existing) {
    if ("telegram" in target) return linkTelegram(target.telegram, true);
    return send(
      async () =>
        post("/api/auth/google/merge", { mergeToken: target.mergeToken, turnstileToken: await turnstile.take() }),
      () => target,
    );
  }

  // The result of a redirect is in the address (Telegram) or in the storage of the tab (Google): it is taken before
  // the page rewrites it.
  useEffect(() => {
    returnedGoogle.current = takeGoogleResult(true) ?? returnedGoogle.current;

    const url = new URL(window.location.href);
    if (!url.searchParams.has(LINK_PARAM)) return;

    const user = readTelegramAuthFromHash();
    clearTelegramAuthHash();
    url.searchParams.delete(LINK_PARAM);
    window.history.replaceState(null, "", `${url.pathname}${url.search}`);
    if (user) returnedTelegram.current = user;
  }, []);

  // It can be used only once the status of the session says that this is a guest.
  useEffect(() => {
    if (!anonymous) return;
    const user = returnedTelegram.current;
    const google = returnedGoogle.current;
    if (!user && !google) return;
    returnedTelegram.current = null;
    returnedGoogle.current = null;
    setLinkOpen(true);
    if (user) void linkTelegram(user, false);
    else if (google) {
      void send(
        () => finishGoogleAuth(google),
        (body) => ({ mergeToken: body.mergeToken ?? "" }),
      );
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [anonymous]);

  if (!linkOpen || !anonymous) return null;

  function close() {
    setLinkOpen(false);
    setExisting(null);
    setError(null);
  }

  return (
    <div className="fixed inset-0 z-999 bg-black/90 w-full h-full flex items-center justify-center px-6">
      <div
        role="dialog"
        aria-modal="true"
        className="bg-surface border border-border rounded-2xl flex flex-col p-6 gap-6 justify-center items-center w-full max-w-100"
      >
        <h2 className="text-h2 text-center">{existing ? t("existsTitle") : t("title")}</h2>
        <p className="text-body text-center text-foreground-secondary">
          {existing ? t("existsDescription") : t("description")}
        </p>
        {error && <p className="text-caption text-center text-error">{error}</p>}
        <div className="flex w-full flex-col gap-2">
          <Turnstile controller={turnstile} />
          {existing ? (
            <button
              type="button"
              disabled={busy || !turnstileReady}
              onClick={() => void confirmMerge(existing)}
              className="bg-primary text-on-primary text-btn py-3 px-6 rounded-lg hover:bg-primary-hover hover:cursor-pointer w-full disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {busy ? t("working") : t("merge")}
            </button>
          ) : (
            <>
              {options?.google && (
                <GoogleLoginButton turnstile={turnstile} link label={t("google")} />
              )}
              <TelegramLoginButton
                turnstile={turnstile}
                onAuth={(user) => linkTelegram(user, false)}
                returnParam={LINK_PARAM}
                label={t("telegram")}
              />
            </>
          )}
          <button
            type="button"
            disabled={busy}
            onClick={close}
            className="w-full rounded-lg border border-border px-6 py-3 text-center text-btn text-foreground hover:border-foreground-muted hover:cursor-pointer disabled:opacity-50"
          >
            {t("cancel")}
          </button>
        </div>
      </div>
    </div>
  );
}
