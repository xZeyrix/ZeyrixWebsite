import { apiFetch } from "@/src/lib/api";
import { getClientTimezone } from "@/src/lib/timezone";
import { getDeviceId } from "@/src/lib/deviceId";

// Google sends the browser to one fixed address (/auth/google/), so where the user came from and what Google answered
// are kept in the session storage of the tab.
const FLOW_KEY = "google:flow";
const RESULT_KEY = "google:result";

interface GoogleFlow {
  returnTo: string;
  link: boolean;
}

export interface GoogleResult {
  code: string;
  state: string;
}

/** Leaves for Google. Resolves to false when the backend did not start the sign-in. */
export async function startGoogleAuth(turnstileToken: string, locale: string, link: boolean): Promise<boolean> {
  const res = await apiFetch(link ? "/api/auth/google/link/start" : "/api/auth/google/start", {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ turnstileToken, locale, timezone: getClientTimezone() }),
  });
  if (!res.ok) return false;

  const { url } = (await res.json()) as { url: string };
  const flow: GoogleFlow = { returnTo: window.location.pathname + window.location.search, link };
  sessionStorage.setItem(FLOW_KEY, JSON.stringify(flow));
  window.location.assign(url);
  return true;
}

/** Keeps Google's answer and returns the page to go back to. */
export function keepGoogleResult(result: GoogleResult | null): string {
  let flow: GoogleFlow | null = null;
  try {
    flow = JSON.parse(sessionStorage.getItem(FLOW_KEY) ?? "null") as GoogleFlow | null;
  } catch {
    flow = null;
  }
  sessionStorage.removeItem(FLOW_KEY);

  if (flow && result) {
    sessionStorage.setItem(RESULT_KEY, JSON.stringify({ ...result, link: flow.link }));
  }
  const returnTo = flow?.returnTo;
  return returnTo && returnTo.startsWith("/") && !returnTo.startsWith("//") ? returnTo : "/login/";
}

/** Google's answer for signing in (`link: false`) or linking a guest, handed out once. */
export function takeGoogleResult(link: boolean): GoogleResult | null {
  try {
    const stored = JSON.parse(sessionStorage.getItem(RESULT_KEY) ?? "null") as
      | (GoogleResult & { link: boolean })
      | null;
    if (!stored || stored.link !== link) return null;
    sessionStorage.removeItem(RESULT_KEY);
    return { code: stored.code, state: stored.state };
  } catch {
    return null;
  }
}

export function finishGoogleAuth(result: GoogleResult) {
  const deviceId = getDeviceId();
  return apiFetch("/api/auth/google/callback", {
    method: "POST",
    credentials: "include",
    // The device is sent since a new account may be opened here: the backend limits how many one may open.
    headers: { "Content-Type": "application/json", ...(deviceId ? { "X-Device-Id": deviceId } : {}) },
    body: JSON.stringify(result),
  });
}
