"use client";

import { useEffect, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import { useConnection } from "./ConnectionContext";
import AccountLinkDialog from "./AccountLinkDialog";
import AccountRestoreScreen from "./AccountRestoreScreen";
import { SettingsOverlay } from "@/src/components/settings/SettingsOverlay";
import { forgetSettingsReopen } from "@/src/components/settings/reopen";
import { apiFetch } from "@/src/lib/api";

export default function AuthGate({ children }: { children: ReactNode }) {
  const {
    setState, setAccess, setAccessReason, setUsername, setAnonymous, setAuth, authRetryKey,
    setDeletionDate, auth, accessReason, settingsOpen, setSettingsOpen, retryAuth,
  } = useConnection();
  const pathname = usePathname();

  useEffect(() => {
    let active = true;

    async function checkStatus() {
      try {
        const response = await apiFetch("/api/auth/status", {
          credentials: "include",
        });

        if (!response.ok) {
          throw new Error(`Auth status returned ${response.status}`);
        }

        const data: {
          authenticated: boolean;
          access: boolean;
          username: string | null;
          anonymous: boolean;
          reason: string | null;
          deletionDate: string | null;
        } = await response.json();

        if (!active) return;

        setState("ready");
        setAuth(data.authenticated ? "authenticated" : "needs_auth");
        setAccess(data.access ? "granted" : "disabled");
        setAccessReason(data.reason);
        setUsername(data.username);
        setAnonymous(data.anonymous);
        setDeletionDate(data.deletionDate);
      } catch {
        if (!active) return;
        setState("unreachable");
        setAuth("error");
      }
    }

    checkStatus();
    return () => {
      active = false;
    };
  }, [authRetryKey, setAccess, setAccessReason, setAnonymous, setAuth, setDeletionDate, setState, setUsername]);

  function closeSettings() {
    forgetSettingsReopen();
    setSettingsOpen(false);
  }

  // The legal pages stay readable: everything else is replaced until the account is restored.
  const leaving = accessReason === "ACCOUNT_PENDING_DELETION" && auth !== "needs_auth" && !pathname.includes("/legal/");
  if (leaving) return <AccountRestoreScreen />;

  // The dialog goes first: its effect has to read the address before the page rewrites it.
  return (
    <>
      <AccountLinkDialog />
      {children}
      {settingsOpen && auth === "authenticated" && (
        <SettingsOverlay
          onClose={closeSettings}
          onDeleted={() => {
            closeSettings();
            retryAuth();
          }}
        />
      )}
    </>
  );
}
