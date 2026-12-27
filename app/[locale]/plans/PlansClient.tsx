"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { useConnection } from "@/src/components/auth/ConnectionContext";
import ConnectionErrorScreen from "@/src/components/auth/ConnectionErrorScreen";
import ConnectionCheckingScreen from "@/src/components/auth/ConnectionCheckingScreen";
import { Header } from "@/src/components/header/main";
import { Footer } from "@/src/components/footer/main";
import { usePlansData } from "@/src/hooks/usePlansData";
import { CurrentPlan } from "@/src/components/plans/CurrentPlan";
import { PlanCard } from "@/src/components/plans/PlanCard";
import { PrivacyCard } from "@/src/components/plans/PrivacyCard";
import { GetAccessModal } from "@/src/components/modals/getAccess";
import { PLAN_ORDER } from "@/src/types/plans";

export default function PlansClient() {
  const t = useTranslations("plans");
  const { auth } = useConnection();
  const data = usePlansData(auth === "authenticated");
  const [contactOpen, setContactOpen] = useState(false);

  const currentPlanId = data.subscription?.plan.id ?? null;
  const plans = data.plans
    ? [...data.plans].sort((a, b) => PLAN_ORDER.indexOf(a.id) - PLAN_ORDER.indexOf(b.id))
    : null;

  // As in the chat: a spinner while the server is being asked (also after "Try again", so a failed retry
  // does not flash the page), and the error page when it cannot be reached. A retry loads the plans again too.
  if (auth === "checking") {
    return <ConnectionCheckingScreen />;
  }

  if (auth === "error") {
    return <ConnectionErrorScreen onRetry={data.retry} />;
  }

  return (
    <>
      <Header />
      <main>
        <div className="mx-auto flex w-full max-w-6xl flex-col gap-12 px-6 pb-24 pt-28 lg:pt-32">
          <header className="flex max-w-3xl flex-col gap-4">
            <p className="text-overline uppercase text-primary">{t("overline")}</p>
            <h1 className="text-display text-foreground">{t("title")}</h1>
            <p className="text-body-lg text-foreground-secondary">{t("subtitle")}</p>
          </header>

          <div className="grid gap-6 lg:grid-cols-[3fr_2fr]">
            <CurrentPlan subscription={data.subscription} failed={data.accountFailed} onRetry={data.retry} />
            {data.privacy && (
              <PrivacyCard
                privacy={data.privacy}
                saving={data.saving}
                saveError={data.saveError}
                onChange={(optOut) => void data.changeTrainingOptOut(optOut)}
                onLoggingFallbackChange={(optOut) => void data.changeLoggingFallbackOptOut(optOut)}
              />
            )}
          </div>

          <section aria-labelledby="plans-list" className="flex flex-col gap-6">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
              <h2 id="plans-list" className="text-h1 text-foreground">
                {t("compareTitle")}
              </h2>
              <p className="max-w-xl rounded-lg border border-border bg-surface px-4 py-3 text-body-sm text-foreground-secondary">
                {t("paymentUnavailable")}
              </p>
            </div>

            {plans ? (
              <div className="grid gap-x-6 gap-y-8 pt-3 md:grid-cols-2 xl:grid-cols-4">
                {plans.map((plan) => (
                  <PlanCard key={plan.id} plan={plan} current={plan.id === currentPlanId} />
                ))}
              </div>
            ) : data.plansFailed ? (
              <div className="flex flex-col items-start gap-4 rounded-2xl border border-border bg-surface p-6">
                <p className="text-body text-foreground-secondary">{t("loadFailed")}</p>
                <button
                  type="button"
                  onClick={data.retry}
                  className="rounded-lg border border-border px-6 py-3 text-btn text-foreground transition hover:border-foreground-muted hover:cursor-pointer"
                >
                  {t("retry")}
                </button>
              </div>
            ) : (
              <div className="grid gap-6 md:grid-cols-2 xl:grid-cols-4" aria-busy="true">
                {PLAN_ORDER.map((id) => (
                  <div key={id} className="h-96 animate-pulse rounded-2xl border border-border bg-surface" />
                ))}
              </div>
            )}
          </section>

          <section className="flex flex-col items-start gap-4 rounded-2xl border border-border bg-surface p-6 sm:flex-row sm:items-center sm:justify-between sm:p-8">
            <div className="flex max-w-2xl flex-col gap-1">
              <h2 className="text-h2 text-foreground">{t("moreTitle")}</h2>
              <p className="text-body text-foreground-muted">{t("moreText")}</p>
            </div>
            <button
              type="button"
              onClick={() => setContactOpen(true)}
              className="shrink-0 rounded-lg bg-primary px-6 py-3 text-btn text-on-primary transition hover:bg-primary-hover hover:cursor-pointer"
            >
              {t("contactUs")}
            </button>
          </section>

          {contactOpen && <GetAccessModal onClose={() => setContactOpen(false)} />}
        </div>
      </main>
      <Footer />
    </>
  );
}
