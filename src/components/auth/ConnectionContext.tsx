"use client";

import { createContext, useContext, useState, type ReactNode } from "react";
import { shouldReopenSettings } from "@/src/components/settings/reopen";

type ConnectionState = "connecting" | "ready" | "unreachable";
type Access = "loading" | "granted" | "disabled";
export type AuthState = "checking" | "needs_auth" | "authenticated" | "error";

interface ConnectionContextValue {
  state: ConnectionState;
  access: Access;
  // Why the access is off, as the error code of the backend; null when it is on or for spent credits found mid-chat.
  accessReason: string | null;
  setAccessReason: (s: string | null) => void;
  username: string | null;
  // A guest account: nothing is linked to it yet.
  anonymous: boolean;
  // When the account that waits for deletion is removed for good.
  deletionDate: string | null;
  setDeletionDate: (s: string | null) => void;
  settingsOpen: boolean;
  setSettingsOpen: (s: boolean) => void;
  // The dialog that links Telegram or Google to a guest account.
  linkOpen: boolean;
  auth: AuthState;
  setState: (s: ConnectionState) => void;
  setAccess: (s: Access) => void;
  setUsername: (s: string | null) => void;
  setAnonymous: (s: boolean) => void;
  setLinkOpen: (s: boolean) => void;
  setAuth: (s: AuthState) => void;
  retryAuth: () => void;
  authRetryKey: number;
}

const ConnectionContext = createContext<ConnectionContextValue | null>(null);

export function ConnectionProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<ConnectionState>("connecting");
  const [access, setAccess] = useState<Access>("loading");
  const [accessReason, setAccessReason] = useState<string | null>(null);
  const [auth, setAuth] = useState<AuthState>("checking");
  const [authRetryKey, setAuthRetryKey] = useState(0);
  const [username, setUsername] = useState<string | null>(null);
  const [anonymous, setAnonymous] = useState(false);
  const [linkOpen, setLinkOpen] = useState(false);
  const [deletionDate, setDeletionDate] = useState<string | null>(null);
  // Comes back open after a change of the language, which builds the provider anew.
  const [settingsOpen, setSettingsOpen] = useState(shouldReopenSettings);

  function retryAuth() {
    setAuth("checking");
    setAuthRetryKey((key) => key + 1);
  }

  return (
    <ConnectionContext.Provider
      value={{
        state,
        access,
        accessReason,
        setAccessReason,
        username,
        anonymous,
        deletionDate,
        setDeletionDate,
        settingsOpen,
        setSettingsOpen,
        linkOpen,
        auth,
        setState,
        setAccess,
        setUsername,
        setAnonymous,
        setLinkOpen,
        setAuth,
        retryAuth,
        authRetryKey,
      }}
    >
      {children}
    </ConnectionContext.Provider>
  );
}

export function useConnection() {
  const ctx = useContext(ConnectionContext);
  if (!ctx)
    throw new Error("useConnection must be used within ConnectionProvider");
  return ctx;
}
