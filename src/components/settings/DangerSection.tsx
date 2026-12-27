"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { useConnection } from "@/src/components/auth/ConnectionContext";
import { deleteAccount } from "@/src/lib/accountApi";

export function DangerSection({ onDeleted }: { onDeleted: () => void }) {
  const t = useTranslations("settings");
  const { anonymous } = useConnection();
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function remove() {
    setBusy(true);
    setError(null);
    try {
      await deleteAccount();
      onDeleted();
    } catch {
      setError(t("actionFailed"));
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-3">
        <h3 className="text-h4 text-foreground">{t("deleteTitle")}</h3>
        <p className="text-body text-foreground-muted">{t("deleteDescription")}</p>
        {anonymous && <p className="text-body text-foreground-muted">{t("deleteGuestWarning")}</p>}
      </div>

      {error && <p className="text-body-sm text-error">{error}</p>}

      {confirming ? (
        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            disabled={busy}
            onClick={() => void remove()}
            className="rounded-lg border border-error px-5 py-3 text-btn text-error transition-colors hover:cursor-pointer hover:bg-error hover:text-on-primary disabled:cursor-not-allowed disabled:opacity-50"
          >
            {busy ? t("deleting") : t("deleteConfirm")}
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => setConfirming(false)}
            className="rounded-lg border border-border px-5 py-3 text-btn text-foreground transition-colors hover:cursor-pointer hover:border-foreground-muted disabled:cursor-not-allowed disabled:opacity-50"
          >
            {t("cancel")}
          </button>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => setConfirming(true)}
          className="w-fit rounded-lg border border-error px-5 py-3 text-btn text-error transition-colors hover:cursor-pointer hover:bg-error/10"
        >
          {t("deleteButton")}
        </button>
      )}
    </div>
  );
}
