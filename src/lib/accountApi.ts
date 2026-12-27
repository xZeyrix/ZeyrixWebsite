import { apiFetch } from "@/src/lib/api";

function call(path: string, method = "GET") {
  return apiFetch(path, { method, credentials: "include" });
}

async function succeed(request: Promise<Response>): Promise<Response> {
  const res = await request;
  if (!res.ok) throw new Error(`Request failed with ${res.status}`);
  return res;
}

export async function restoreAccount() {
  await succeed(call("/api/account/restore", "POST"));
}
