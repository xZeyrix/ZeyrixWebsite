"use client";

import { useEffect, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import DesktopIcon from "@/src/icons/desktop.svg";
import GlobusIcon from "@/src/icons/globus.svg";
import SmartphoneIcon from "@/src/icons/smartphone.svg";
import TabletIcon from "@/src/icons/tablet.svg";
import {
  deviceKind,
  describeDevice,
  listSessions,
  revokeOtherSessions,
  revokeSession,
  type AccountSession,
  type DeviceKind,
} from "@/src/lib/accountApi";

const DEVICE_ICONS: Record<DeviceKind, typeof DesktopIcon> = {
  desktop: DesktopIcon,
  phone: SmartphoneIcon,
  tablet: TabletIcon,
};

const TEXT_ACTION =
  "shrink-0 text-body-sm text-foreground-secondary underline underline-offset-4 transition-colors hover:cursor-pointer hover:text-primary disabled:cursor-not-allowed disabled:opacity-50";

const BUTTON =
  "rounded-lg border border-border px-5 py-3 text-btn text-foreground transition-colors hover:cursor-pointer hover:border-foreground-muted disabled:cursor-not-allowed disabled:opacity-50";

export function SessionsSection() {
  const t = useTranslations("settings");
  const locale = useLocale();
  const [sessions, setSessions] = useState<AccountSession[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmingAll, setConfirmingAll] = useState(false);
  const [version, setVersion] = useState(0);

  useEffect(() => {
    let active = true;
    listSessions()
      .then((loaded) => {
        if (active) setSessions(loaded);
      })
      .catch(() => {
        if (active) setError(t("sessionsFailed"));
      });
    return () => {
      active = false;
    };
  }, [version, t]);

  async function revoke(action: () => Promise<void>) {
    setBusy(true);
    setError(null);
    try {
      await action();
      setConfirmingAll(false);
      setVersion((value) => value + 1);
    } catch {
      setError(t("actionFailed"));
    }
    setBusy(false);
  }

  const date = new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeStyle: "short" });
  const others = sessions?.some((session) => !session.current);

  return (
    <div className="flex flex-col gap-6">
      <p className="text-body text-foreground-muted">{t("sessionsDescription")}</p>
      {error && <p className="text-body-sm text-error">{error}</p>}
      {sessions === null && !error && <p className="text-body-sm text-foreground-muted">{t("loading")}</p>}

      {sessions && sessions.length > 0 && (
        <ul className="flex flex-col divide-y divide-border border-y border-border">
          {sessions.map((session) => {
            const kind = deviceKind(session.userAgent);
            const Icon = kind ? DEVICE_ICONS[kind] : GlobusIcon;

            return (
              <li key={session.id} className="flex items-center gap-4 py-4">
                <Icon className="size-5 shrink-0 text-foreground-secondary" aria-hidden />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-body text-foreground" title={session.userAgent ?? undefined}>
                    {describeDevice(session.userAgent) ?? t("unknownDevice")}
                  </p>
                  <p className="text-caption text-foreground-muted">
                    {[session.ipAddress?.split("/")[0], date.format(new Date(session.lastActivityAt ?? session.createdAt))]
                      .filter(Boolean)
                      .join(" · ")}
                  </p>
                </div>
                {session.current ? (
                  <span className="shrink-0 text-caption text-primary">{t("currentSession")}</span>
                ) : (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void revoke(() => revokeSession(session.id))}
                    className={TEXT_ACTION}
                  >
                    {t("revoke")}
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      )}

      {others &&
        (confirmingAll ? (
          <div className="flex flex-col gap-4">
            <p className="text-body text-foreground-secondary">{t("revokeAllConfirm")}</p>
            <div className="flex flex-wrap gap-3">
              <button
                type="button"
                disabled={busy}
                onClick={() => void revoke(revokeOtherSessions)}
                className="rounded-lg bg-primary px-5 py-3 text-btn text-on-primary transition hover:cursor-pointer hover:bg-primary-hover disabled:cursor-not-allowed disabled:opacity-50"
              >
                {t("revokeAll")}
              </button>
              <button type="button" disabled={busy} onClick={() => setConfirmingAll(false)} className={BUTTON}>
                {t("cancel")}
              </button>
            </div>
          </div>
        ) : (
          <button type="button" onClick={() => setConfirmingAll(true)} className={`${BUTTON} w-fit`}>
            {t("revokeAll")}
          </button>
        ))}
    </div>
  );
}
