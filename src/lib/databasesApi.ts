import { apiFetch } from "./api";
import { normalizeDatabases } from "./databases";
import type {
  Database,
  EditDatabaseInput,
  ExternalConnectionInput,
  RegisterExternalInput,
  RegisteredDatabase,
} from "../types/database";

/**
 * `message` is the backend's own `detail` when it sent a readable one (it is
 * written for the user), otherwise null and the interface shows its own text.
 * Request bodies, and with them passwords, are never put into a result, a log
 * or an error.
 */
export type ApiResult<T> =
  | { ok: true; data: T }
  | { ok: false; status: number; code: string | null; message: string | null };

async function failure(res: Response): Promise<ApiResult<never>> {
  let code: string | null = null;
  let message: string | null = null;
  try {
    const body: unknown = await res.json();
    if (typeof body === "object" && body !== null) {
      const record = body as Record<string, unknown>;
      if (typeof record.code === "string") code = record.code;
      // A validation error (422) has a list in `detail`: not meant to be shown.
      if (typeof record.detail === "string") message = record.detail;
    }
  } catch {
    // not JSON
  }
  return { ok: false, status: res.status, code, message };
}

async function send<T>(
  path: string,
  method: "GET" | "POST" | "PATCH" | "DELETE",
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
    if (!res.ok) return await failure(res);
    return { ok: true, data: await read(res) };
  } catch {
    // Network failure: status 0 means "never reached the server".
    return { ok: false, status: 0, code: null, message: null };
  }
}

const readNothing = async () => null;

export function fetchDatabases(): Promise<ApiResult<Database[]>> {
  return send("/api/databases/", "GET", undefined, async (res) =>
    normalizeDatabases(await res.json()),
  );
}

export function checkExternalDatabase(
  input: ExternalConnectionInput,
): Promise<ApiResult<null>> {
  return send("/api/databases/external/check", "POST", input, readNothing);
}

export function registerExternalDatabase(
  input: RegisterExternalInput,
): Promise<ApiResult<RegisteredDatabase>> {
  return send("/api/databases/external", "POST", input, async (res) => {
    const data = (await res.json()) as RegisteredDatabase;
    return data;
  });
}

export function editDatabase(
  input: EditDatabaseInput,
): Promise<ApiResult<null>> {
  return send(
    `/api/databases/${encodeURIComponent(input.databaseId)}`,
    "PATCH",
    input,
    readNothing,
  );
}

export function deleteDatabase(databaseId: string): Promise<ApiResult<null>> {
  return send("/api/databases/", "DELETE", { databaseId }, readNothing);
}

export function addDatabaseMember(
  databaseId: string,
  userId: string,
  roleId: string,
): Promise<ApiResult<null>> {
  return send(
    "/api/databases/membership",
    "POST",
    { databaseId, userId, roleId },
    readNothing,
  );
}

/**
 * With `membershipId` a manager removes another member. Without it a member
 * leaves the database themselves (the backend refuses that shape for managers).
 */
export function removeDatabaseMember(
  databaseId: string,
  membershipId: string | null,
): Promise<ApiResult<null>> {
  return send(
    "/api/databases/membership",
    "DELETE",
    { databaseId, membershipId },
    readNothing,
  );
}
