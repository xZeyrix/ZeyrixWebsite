/** A path of the site with the locale in front, as the static export serves it (`/ru/plans/`). */
export function localePath(locale: string, path: string): string {
  const clean = path.startsWith("/") ? path : `/${path}`;
  return `/${locale}${clean}`;
}

/** The same page in another locale: swaps the first segment of the current path. */
export function switchLocalePath(pathname: string, locale: string): string {
  const segments = pathname.split("/").filter(Boolean);
  segments[0] = locale;
  return `/${segments.join("/")}${pathname.endsWith("/") || segments.length === 1 ? "/" : ""}`;
}
