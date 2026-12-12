/**
 * An error must always carry a payload the UI can render. The backend (or a
 * broken connection) sometimes gives an empty / non-string message, which used
 * to produce an error bubble without any text.
 */
export const EMPTY_ERROR_CODE = "EMPTY_ERROR_MESSAGE";

export function normalizeErrorText(message: unknown): string {
  if (typeof message === "string") {
    if (message.trim()) return message;
  } else if (message != null) {
    try {
      const json = JSON.stringify(message);
      if (json && json !== "{}" && json !== "[]") return json;
    } catch {
      // fall through
    }
  }
  return JSON.stringify({ error_code: EMPTY_ERROR_CODE });
}
