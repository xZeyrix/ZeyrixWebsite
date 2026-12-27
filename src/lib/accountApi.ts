import { apiFetch } from "@/src/lib/api";

export interface AccountSession {
  id: string;
  userAgent: string | null;
  ipAddress: string | null;
  createdAt: string;
  lastActivityAt: string | null;
  current: boolean;
}

function call(path: string, method = "GET") {
  return apiFetch(path, { method, credentials: "include" });
}

async function succeed(request: Promise<Response>): Promise<Response> {
  const res = await request;
  if (!res.ok) throw new Error(`Request failed with ${res.status}`);
  return res;
}

export async function listSessions(): Promise<AccountSession[]> {
  return (await succeed(call("/api/account/sessions"))).json();
}

export async function revokeSession(id: string) {
  const res = await call(`/api/account/sessions/${encodeURIComponent(id)}`, "DELETE");
  // Closed already (signed out there meanwhile) is what was asked for.
  if (!res.ok && res.status !== 404) throw new Error(`Request failed with ${res.status}`);
}

export async function revokeOtherSessions() {
  await succeed(call("/api/account/sessions", "DELETE"));
}

export async function deleteAccount() {
  await succeed(call("/api/account/", "DELETE"));
}

export async function restoreAccount() {
  await succeed(call("/api/account/restore", "POST"));
}

export type DeviceKind = "desktop" | "phone" | "tablet";

/** Phone, tablet or computer out of a user agent; null when it does not say. */
export function deviceKind(userAgent: string | null): DeviceKind | null {
  if (!userAgent) return null;
  // Android tablets leave "Mobile" out of their user agent, phones keep it.
  if (/iPad|Tablet|PlayBook|Silk/.test(userAgent) || (/Android/.test(userAgent) && !/Mobi/.test(userAgent))) {
    return "tablet";
  }
  if (/Mobi|iPhone|iPod/.test(userAgent)) return "phone";
  if (/Windows|Mac OS X|Macintosh|CrOS|Linux/.test(userAgent)) return "desktop";
  return null;
}

/** "Chrome · Windows" out of a user agent; null when neither is recognised. */
export function describeDevice(userAgent: string | null): string | null {
  if (!userAgent) return null;
  const browser = [
    ["Edge", /Edg\//],
    ["Opera", /OPR\//],
    ["Firefox", /Firefox\//],
    ["Chrome", /Chrome\/|CriOS\//],
    ["Safari", /Safari\//],
  ].find(([, pattern]) => (pattern as RegExp).test(userAgent))?.[0];
  const system = [
    ["Android", /Android/],
    ["iOS", /iPhone|iPad|iPod/],
    ["Windows", /Windows/],
    ["macOS", /Mac OS X/],
    ["Linux", /Linux/],
  ].find(([, pattern]) => (pattern as RegExp).test(userAgent))?.[0];
  return [browser, system].filter(Boolean).join(" · ") || null;
}
