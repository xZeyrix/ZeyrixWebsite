"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { useFormatter, useLocale, useTranslations } from "next-intl";
import { useConnection } from "@/src/components/auth/ConnectionContext";
import { formatDate } from "@/src/lib/formatDate";
import { localePath } from "@/src/lib/localePath";
import type { Subscription } from "@/src/types/plans";

type CurrentPlanProps = {
  subscription: Subscription | null;
  failed: boolean;
  onRetry: () => void;
};

function Frame({ children }: { children: ReactNode }) {
  return (
    <section className="flex flex-col gap-5 rounded-2xl border border-border bg-surface p-6 sm:p-8">
      {children}
    </section>
  );
}

export function CurrentPlan({ subscription, failed, onRetry }: CurrentPlanProps) {
  const t = useTranslations("plans.current");
  const names = useTranslations("plans.name");
  const format = useFormatter();
  const locale = useLocale();
  const { auth, retryAuth } = useConnection();

  if (auth === "checking" || (auth === "authenticated" && !subscription && !failed)) {
    return (
      <Frame>
        <div className="h-6 w-48 animate-pulse rounded bg-elevated" />
        <div className="h-2 w-full animate-pulse rounded-full bg-elevated" />
        <div className="h-4 w-64 animate-pulse rounded bg-elevated" />
      </Frame>
    );
  }

  if (auth === "needs_auth") {
    const next = encodeURIComponent(localePath(locale, "/plans/"));

    return (
      <Frame>
        <h2 className="text-h2 text-foreground">{t("signInTitle")}</h2>
        <p className="text-body text-foreground-muted">{t("signInText")}</p>
        <Link
          href={`${localePath(locale, "/login/")}?next=${next}`}
          className="w-fit rounded-lg bg-primary px-6 py-3 text-btn text-on-primary transition hover:bg-primary-hover"
        >
          {t("signIn")}
        </Link>
      </Frame>
    );
  }

  if (auth === "error" || failed || !subscription) {
    return (
      <Frame>
        <h2 className="text-h2 text-foreground">{t("loadFailedTitle")}</h2>
        <p className="text-body text-foreground-muted">{t("loadFailedText")}</p>
        <button
          type="button"
          onClick={auth === "error" ? retryAuth : onRetry}
          className="w-fit rounded-lg border border-border px-6 py-3 text-btn text-foreground transition hover:border-foreground-muted hover:cursor-pointer"
        >
          {t("retry")}
        </button>
      </Frame>
    );
  }

  const { plan, credits } = subscription;
  const leftShare = credits && credits.granted > 0 ? Math.max(0, Math.min(100, (credits.left / credits.granted) * 100)) : 0;

  return (
    <Frame>
      <div className="flex flex-col gap-1">
        <p className="text-overline uppercase text-primary">{t("overline")}</p>
        <h2 className="text-h1 text-foreground">{t("title", { plan: names(plan.id) })}</h2>
        <p className="text-body-sm text-foreground-muted">{t(`source.${subscription.source}`)}</p>
      </div>

      {credits ? (
        <div className="flex flex-col gap-3">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <p className="text-body text-foreground">
              {t("creditsLeft", { left: format.number(Math.floor(credits.left)), granted: format.number(credits.granted) })}
            </p>
            <p className="text-body-sm text-foreground-muted">
              {t("creditsRenew", { date: formatDate(credits.periodEnd, locale, { time: true }) })}
            </p>
          </div>
          <div
            role="progressbar"
            aria-label={t("creditsMeter")}
            aria-valuemin={0}
            aria-valuemax={Math.round(credits.granted)}
            aria-valuenow={Math.round(credits.left)}
            className="h-2 w-full overflow-hidden rounded-full bg-elevated"
          >
            <div className="h-full rounded-full bg-primary transition-[width]" style={{ width: `${leftShare}%` }} />
          </div>
        </div>
      ) : (
        <p className="text-body text-foreground-secondary">{t("unlimited")}</p>
      )}

      {subscription.planEndsAt && (
        <p className="text-body-sm text-foreground-muted">
          {t(subscription.cancelAtPeriodEnd ? "endsNoRenew" : "activeUntil", {
            date: formatDate(subscription.planEndsAt, locale),
          })}
        </p>
      )}

      {subscription.anonymous && (
        <p className="rounded-lg border border-border bg-elevated px-4 py-3 text-body-sm text-foreground-secondary">
          {t("anonymousNote")}
        </p>
      )}
    </Frame>
  );
}
