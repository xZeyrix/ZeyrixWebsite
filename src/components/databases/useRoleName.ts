"use client";

import { useTranslations } from "next-intl";

/**
 * The display name of a role. The default roles (Owner, Reader, Developer,
 * Admin) are translated, a role with any other name is shown as it is.
 */
export function useRoleName() {
  const t = useTranslations("databases");

  return (name: string): string => {
    const key = `role_${name.toLowerCase()}`;
    return t.has(key) ? t(key) : name;
  };
}
