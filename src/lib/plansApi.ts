import { apiFetch } from "./api";
import type { ApiResult } from "./databasesApi";
import type { PlanInfo, PrivacySettings, Subscription } from "../types/plans";

async function request<T>(
  path: string,
  method: "GET" | "PUT",
  body: unknown,
  read: (res: Response) => Promise<T>,
): Promise<ApiResult<T>> {
  try {
    const res = await apiFetch(path, {
      method,
      credentials: "include",
      cache: "no-store",
      headers: body === undefined ? undefined : { "Content-Type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
    });

    if (!res.ok) {
      let message: string | null = null;
      try {
        const payload: unknown = await res.json();
        if (typeof payload === "object" && payload !== null) {
          const detail = (payload as Record<string, unknown>).detail;
          // A validation error has a list in `detail`: not meant to be shown.
          if (typeof detail === "string") message = detail;
        }
      } catch {
        // not JSON
      }
      return { ok: false, status: res.status, code: null, message };
    }

    return { ok: true, data: await read(res) };
  } catch {
    // Network failure: status 0 means "never reached the server".
    return { ok: false, status: 0, code: null, message: null };
  }
}

/** The plans are the same for everybody: no sign-in is needed. */
export function fetchPlans(): Promise<ApiResult<PlanInfo[]>> {
  return request("/api/plans", "GET", undefined, async (res) => {
    const body = (await res.json()) as { plans: PlanInfo[] };
    return body.plans;
  });
}

export function fetchSubscription(): Promise<ApiResult<Subscription>> {
  return request("/api/subscription", "GET", undefined, async (res) => (await res.json()) as Subscription);
}

export function fetchPrivacy(): Promise<ApiResult<PrivacySettings>> {
  return request("/api/privacy", "GET", undefined, async (res) => (await res.json()) as PrivacySettings);
}

export function setLoggingFallbackOptOut(optOut: boolean): Promise<ApiResult<PrivacySettings>> {
  return request("/api/privacy/logging-fallback", "PUT", { optOut }, async (res) => (await res.json()) as PrivacySettings);
}

export function setTrainingOptOut(optOut: boolean): Promise<ApiResult<PrivacySettings>> {
  return request("/api/privacy/training", "PUT", { optOut }, async (res) => (await res.json()) as PrivacySettings);
}
