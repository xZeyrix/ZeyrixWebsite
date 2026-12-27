"use client";

import { useEffect, useState } from "react";
import { apiFetch } from "@/src/lib/api";

export interface AuthOptions {
  anonymousSignup: boolean;
  freeTier: boolean;
  google: boolean;
}

/** Which ways in the backend offers right now; null until it has answered. */
export function useAuthOptions(): AuthOptions | null {
  const [options, setOptions] = useState<AuthOptions | null>(null);

  useEffect(() => {
    let active = true;
    apiFetch("/api/auth/options")
      .then((res) => (res.ok ? (res.json() as Promise<AuthOptions>) : null))
      .then((data) => {
        if (active && data) setOptions(data);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  return options;
}
