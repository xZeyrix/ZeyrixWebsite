"use client";

import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import ErrorIcon from "@/src/icons/warning.svg";
import { localePath } from "@/src/lib/localePath";
import { useConnection } from "./ConnectionContext";

/**
 * The page shown instead of the content when the server cannot be reached.
 * The main button asks the connection to check again; the quiet one leads to the home page.
 * `onRetry` is for a page that has data of its own to load again once the connection is back.
 */
export default function ConnectionErrorScreen({ onRetry }: { onRetry?: () => void }) {
  const t = useTranslations("connectionError");
  const locale = useLocale();
  const { retryAuth } = useConnection();

  return (
    <div className="flex h-dvh items-center justify-center bg-background px-6">
      <div className="flex max-w-md flex-col items-center gap-4 text-center">
        <div className="flex size-14 items-center justify-center rounded-2xl border border-error/30 bg-error/10 text-2xl text-error">
          <ErrorIcon className="size-5" />
        </div>
        <h1 className="text-h2 text-foreground">{t("title")}</h1>
        <p className="text-body-sm text-foreground-muted">{t("text")}</p>

        <div className="mt-2 flex w-full flex-col gap-3 sm:w-auto sm:flex-row">
          <button
            type="button"
            onClick={() => {
              retryAuth();
              onRetry?.();
            }}
            className="rounded-xl bg-primary px-5 py-3 text-btn text-on-primary transition hover:bg-primary-hover hover:cursor-pointer"
          >
            {t("button")}
          </button>
          <Link
            href={localePath(locale, "/")}
            className="rounded-xl border border-border px-5 py-3 text-center text-btn text-foreground-secondary transition hover:border-foreground-muted hover:text-foreground"
          >
            {t("home")}
          </Link>
        </div>
      </div>
    </div>
  );
}
