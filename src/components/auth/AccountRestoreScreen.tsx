"use client";

import { useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useConnection } from "./ConnectionContext";
import { apiFetch } from "@/src/lib/api";
import { restoreAccount } from "@/src/lib/accountApi";
import { localePath } from "@/src/lib/localePath";

/** Takes the place of the site while the account waits for deletion: it can only be restored or signed out of. */
export default function AccountRestoreScreen() {
  const t = useTranslations("accountRestore");
  const locale = useLocale();
  const router = useRouter();
  const { deletionDate, anonymous, retryAuth, setAuth, setAccess, setAccessReason } = useConnection();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);

  async function restore() {
    setBusy(true);
    setError(false);
    try {
      await restoreAccount();
      // Everything on the page is loaded anew for the restored account.
      window.location.reload();
    } catch {
      setError(true);
      setBusy(false);
      retryAuth();
    }
  }

  async function signOut() {
    setBusy(true);
    try {
      await apiFetch("/api/auth/logout", { method: "POST", credentials: "include" });
    } catch {
      // Leave the screen even if the network fails.
    }
    setAccess("disabled");
    setAccessReason(null);
    setAuth("needs_auth");
    router.replace(localePath(locale, "/login/"));
  }

  const date = deletionDate
    ? new Intl.DateTimeFormat(locale, { dateStyle: "long" }).format(new Date(deletionDate))
    : "";

  return (
    <main className="flex min-h-dvh items-center justify-center bg-background px-6">
      <div className="flex w-full max-w-sm flex-col gap-4">
        <h1 className="text-h2 text-foreground">{t("title")}</h1>
        <p className="text-body-sm text-foreground-secondary">{t("description", { date })}</p>
        {anonymous && <p className="text-body-sm text-foreground-muted">{t("guestWarning")}</p>}
        {error && <p className="text-caption text-error">{t("failed")}</p>}
        <button
          type="button"
          disabled={busy}
          onClick={() => void restore()}
          className="w-full rounded-lg bg-primary px-6 py-3 text-btn text-on-primary hover:cursor-pointer hover:bg-primary-hover disabled:cursor-not-allowed disabled:opacity-50"
        >
          {t("restore")}
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={() => void signOut()}
          className="w-full rounded-lg border border-border px-6 py-3 text-btn text-foreground hover:cursor-pointer hover:border-foreground-muted disabled:opacity-50"
        >
          {t("signOut")}
        </button>
      </div>
    </main>
  );
}
