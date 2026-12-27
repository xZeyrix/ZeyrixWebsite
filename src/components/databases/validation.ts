import { DATABASE_NAME_PATTERN } from "@/src/lib/databases";

/** Keys of the messages in the "databases" namespace. */
export type ValidationError =
  | "errRequired"
  | "errName"
  | "errHost"
  | "errPort"
  | "errTooLong";

export function validateName(value: string): ValidationError | null {
  if (!value) return "errRequired";
  if (value.length > 63 || !DATABASE_NAME_PATTERN.test(value)) return "errName";
  return null;
}

export function validateHost(value: string): ValidationError | null {
  if (!value) return "errRequired";
  if (value.length > 253) return "errTooLong";
  // A URL or a path pasted instead of a host name.
  if (/[\s/\\@?#]/.test(value) || value.includes("://")) return "errHost";
  return null;
}

export function parsePort(value: string): number | null {
  if (!/^\d{1,5}$/.test(value.trim())) return null;
  const port = Number(value);
  return port >= 1 && port <= 65535 ? port : null;
}

export function validatePort(value: string): ValidationError | null {
  if (!value.trim()) return "errRequired";
  return parsePort(value) === null ? "errPort" : null;
}

export function validateRequired(
  value: string,
  max: number,
): ValidationError | null {
  if (!value.trim()) return "errRequired";
  if (value.length > max) return "errTooLong";
  return null;
}

export function validateSecret(value: string): ValidationError | null {
  if (!value) return "errRequired";
  if (value.length > 1024) return "errTooLong";
  return null;
}
