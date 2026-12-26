"use client";

import { useEffect } from "react";
import { keepGoogleResult } from "@/src/lib/googleAuth";

// The redirect URI registered at Google. It has no locale and no providers: it only hands the answer to the page the
// user left from, which finishes the sign-in.
export default function GoogleCallbackPage() {
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const code = params.get("code");
    const state = params.get("state");
    window.location.replace(keepGoogleResult(code && state ? { code, state } : null));
  }, []);

  return <div className="min-h-dvh bg-background" />;
}
