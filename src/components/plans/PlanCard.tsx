"use client";

import { useFormatter, useTranslations } from "next-intl";
import CheckIcon from "@/src/icons/check.svg";
import type { PlanInfo } from "@/src/types/plans";

type Feature = { included: boolean; text: string };

export function PlanCard({ plan, current }: { plan: PlanInfo; current: boolean }) {
  const t = useTranslations("plans");
  const format = useFormatter();

  const features: Feature[] = [
    plan.canCreateManagedDatabases
      ? { included: true, text: t("feature.managedDatabases", { count: plan.maxManagedDatabases }) }
      : { included: false, text: t("feature.noManagedDatabases") },
    { included: true, text: t("feature.totalDatabases", { count: plan.maxTotalDatabases }) },
    { included: true, text: t("feature.parallelTasks", { count: plan.maxParallelTasks }) },
    {
      included: true,
      text:
        plan.rateLimitMultiplier > 1
          ? t("feature.rateLimitsHigher", { multiplier: format.number(plan.rateLimitMultiplier) })
          : t("feature.rateLimitsStandard"),
    },
    {
      included: plan.paidModels,
      text: t(plan.paidModels ? "feature.premiumModels" : "feature.standardModels"),
    },
    { included: plan.training !== "may_train", text: t(`feature.training.${plan.training}`) },
    ...(plan.personalDataHidden ? [{ included: true, text: t("feature.personalDataHidden") }] : []),
  ];

  return (
    <article
      aria-current={current ? "true" : undefined}
      className={`relative flex flex-col gap-6 rounded-2xl border p-6 ${
        current ? "border-primary bg-primary-surface" : "border-border bg-surface"
      }`}
    >
      {current && (
        <span className="absolute -top-3 left-6 rounded-full bg-primary px-3 py-1 text-overline uppercase text-on-primary">
          {t("currentBadge")}
        </span>
      )}

      <header className="flex flex-col gap-2">
        <h3 className="text-h2 text-foreground">{t(`name.${plan.id}`)}</h3>
        <p className="text-body-sm text-foreground-muted">{t(`tagline.${plan.id}`)}</p>
      </header>

      <div className="flex flex-col gap-1 border-y border-border py-4">
        <p className="text-h1 text-foreground">{format.number(plan.credits)}</p>
        <p className="text-body-sm text-foreground-muted">
          {t(plan.period === "week" ? "creditsEveryWeek" : "creditsEveryMonth")}
        </p>
      </div>

      <ul className="flex flex-1 flex-col gap-3">
        {features.map((feature) => (
          <li
            key={feature.text}
            className={`flex items-start gap-3 text-body-sm ${
              feature.included ? "text-foreground-secondary" : "text-foreground-muted"
            }`}
          >
            {feature.included ? (
              <CheckIcon className="mt-0.5 size-4 shrink-0 text-success" aria-hidden />
            ) : (
              <span className="mt-0.5 w-4 shrink-0 text-center text-foreground-muted" aria-hidden>
                —
              </span>
            )}
            <span>{feature.text}</span>
          </li>
        ))}
      </ul>

      {current ? (
        <p className="rounded-lg border border-primary-outline py-3 text-center text-btn text-primary">
          {t("yourPlan")}
        </p>
      ) : (
        <button
          type="button"
          disabled
          title={t("paymentUnavailable")}
          className="cursor-not-allowed rounded-lg border border-border py-3 text-btn text-foreground-muted opacity-70"
        >
          {t("comingSoon")}
        </button>
      )}
    </article>
  );
}
