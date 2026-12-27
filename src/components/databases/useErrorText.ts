"use client";

import { useTranslations } from "next-intl";

type Failure = { status: number; message: string | null };

/**
 * The text for a failed request. Statuses the interface can explain itself get
 * a localized text; for the rest the backend's own `detail` is the most
 * precise thing there is (it never holds the password).
 */
export function useErrorText() {
  const t = useTranslations("databases");

  return (failure: Failure): string => {
    if (failure.status === 0) return t("networkError");
    if (failure.status === 401) return t("sessionExpired");
    if (failure.status === 429) return t("rateLimited");
    return failure.message ?? t("genericError");
  };
}
