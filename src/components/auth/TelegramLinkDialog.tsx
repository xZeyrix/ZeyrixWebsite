"use client";

import { useEffect, useRef, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import TelegramLoginButton, {
  clearTelegramAuthHash,
  getClientTimezone,
  readTelegramAuthFromHash,
  type TelegramUser,
} from "./TelegramLoginButton";
import { useConnection } from "./ConnectionContext";
import { apiFetch } from "@/src/lib/api";

// Marks the address Telegram sends the user back to (the redirect flow), so that the result is used to link the guest
// account and not to sign in.
const LINK_PARAM = "tgLink";

// A guest adds Telegram to their account and keeps their chats. When Telegram already has an account, the guest is
// asked whether to move everything into it.
export default function TelegramLinkDialog() {
  const { anonymous, linkOpen, setLinkOpen } = useConnection();
  const t = useTranslations("telegramLink");
  const locale = useLocale();
  const returned = useRef<TelegramUser | null>(null);
  const [existing, setExisting] = useState<TelegramUser | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function link(user: TelegramUser, merge: boolean) {
    setBusy(true);
    setError(null);
    try {
      const res = await apiFetch("/api/auth/telegram/link", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...user, locale, timezone: getClientTimezone(), merge }),
      });
      const body = await res.json().catch(() => null);

      if (res.ok && body?.status === "account_exists") {
        setExisting(user);
        setBusy(false);
      } else if (res.ok) {
        // Everything on the page was loaded for the guest.
        window.location.reload();
      } else {
        setError(body?.code === "ACCOUNT_BUSY" ? t("busy") : t("failed"));
        setBusy(false);
      }
    } catch {
      setError(t("failed"));
      setBusy(false);
    }
  }

  // The result of the redirect flow is in the address: it is taken before the page rewrites it.
  useEffect(() => {
    const url = new URL(window.location.href);
    if (!url.searchParams.has(LINK_PARAM)) return;

    const user = readTelegramAuthFromHash();
    clearTelegramAuthHash();
    url.searchParams.delete(LINK_PARAM);
    window.history.replaceState(null, "", `${url.pathname}${url.search}`);
    if (user) returned.current = user;
  }, []);

  // It can be used only once the status of the session says that this is a guest.
  useEffect(() => {
    const user = returned.current;
    if (!user || !anonymous) return;
    returned.current = null;
    setLinkOpen(true);
    void link(user, false);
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
          {existing ? (
            <button
              type="button"
              disabled={busy}
              onClick={() => void link(existing, true)}
              className="bg-primary text-on-primary text-btn py-3 px-6 rounded-lg hover:bg-primary-hover hover:cursor-pointer w-full disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {busy ? t("working") : t("merge")}
            </button>
          ) : (
            <TelegramLoginButton
              onAuth={(user) => link(user, false)}
              returnParam={LINK_PARAM}
              label={t("button")}
            />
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
