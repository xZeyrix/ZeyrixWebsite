const pad = (value: number) => String(value).padStart(2, "0");

/**
 * Formats a date for the interface language.
 *
 * Chrome ships no month names for Kazakh, so `Intl` answers "2026 M12 22" there.
 * Kazakh therefore gets the numeric form `22.12.2026 15:12`, which reads the same everywhere
 * and leaves the sentence around it grammatical ("22.12.2026 дейін жарамды").
 */
export function formatDate(
  value: Date | string,
  locale: string,
  options: { time?: boolean; style?: "long" | "medium" } = {},
): string {
  const date = typeof value === "string" ? new Date(value) : value;
  const { time = false, style = "long" } = options;

  if (locale === "kk") {
    const day = `${pad(date.getDate())}.${pad(date.getMonth() + 1)}.${date.getFullYear()}`;
    return time ? `${day} ${pad(date.getHours())}:${pad(date.getMinutes())}` : day;
  }

  return new Intl.DateTimeFormat(locale, time ? { dateStyle: style, timeStyle: "short" } : { dateStyle: style }).format(date);
}
