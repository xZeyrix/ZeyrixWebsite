import { format, formatDistanceToNowStrict } from "date-fns";
import { getDateFnsLocale } from "./date-fns-locale";

/** "12 Dec, 09:00" (year is added only when it is not the current one). */
export function formatTaskDateTime(iso: string, locale: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  const sameYear = date.getFullYear() === new Date().getFullYear();
  return format(date, sameYear ? "d MMM, HH:mm" : "d MMM yyyy, HH:mm", {
    locale: getDateFnsLocale(locale),
  });
}

/** "in 3 hours" / "5 minutes ago". Null when the date is invalid. */
export function formatTaskRelative(iso: string, locale: string): string | null {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return null;
  return formatDistanceToNowStrict(date, {
    addSuffix: true,
    locale: getDateFnsLocale(locale),
  });
}

export function isInPast(iso: string): boolean {
  const ms = new Date(iso).getTime();
  return !Number.isNaN(ms) && ms <= Date.now();
}
