"use client";

import { useTranslations } from "next-intl";
import type { PrivacySettings } from "@/src/types/plans";

type PrivacyCardProps = {
  privacy: PrivacySettings;
  saving: boolean;
  saveError: { message: string | null } | null;
  onChange: (optOut: boolean) => void;
  onLoggingFallbackChange: (optOut: boolean) => void;
};

export function PrivacyCard({ privacy, saving, saveError, onChange, onLoggingFallbackChange }: PrivacyCardProps) {
  const t = useTranslations("plans.privacy");

  return (
    <section className="flex flex-col gap-5 rounded-2xl border border-border bg-surface p-6 sm:p-8">
      <div className="flex flex-col gap-1">
        <p className="text-overline uppercase text-primary">{t("overline")}</p>
        <h2 className="text-h2 text-foreground">{t("title")}</h2>
      </div>

      <p className="text-body text-foreground-secondary">
        {t(privacy.trainingModelsAllowed ? "trainingAllowed" : "trainingNotUsed")}
      </p>

      {privacy.personalDataHidden && (
        <p className="text-body-sm text-foreground-muted">{t("personalDataHidden")}</p>
      )}

      {privacy.canOptOutOfTraining ? (
        <label className="flex cursor-pointer items-start gap-3">
          <input
            type="checkbox"
            checked={privacy.trainingOptOut}
            disabled={saving}
            onChange={(event) => onChange(event.target.checked)}
            className="mt-1 size-4 shrink-0 cursor-pointer accent-primary disabled:cursor-wait"
          />
          <span className="flex flex-col gap-0.5">
            <span className="text-body text-foreground">{t("optOutLabel")}</span>
            <span className="text-body-sm text-foreground-muted">{t("optOutHint")}</span>
          </span>
        </label>
      ) : (
        <p className="text-body-sm text-foreground-muted">
          {t(privacy.plan === "free" ? "choiceNeedsPlus" : "choiceNotNeeded")}
        </p>
      )}

      <label className="flex cursor-pointer items-start gap-3">
        <input
          type="checkbox"
          checked={!privacy.loggingFallbackOptOut}
          disabled={saving}
          onChange={(event) => onLoggingFallbackChange(!event.target.checked)}
          className="mt-1 size-4 shrink-0 cursor-pointer accent-primary disabled:cursor-wait"
        />
        <span className="flex flex-col gap-0.5">
          <span className="text-body text-foreground">{t("loggingFallbackLabel")}</span>
          <span className="text-body-sm text-foreground-muted">{t("loggingFallbackHint")}</span>
        </span>
      </label>

      {saveError && (
        <p role="alert" className="text-body-sm text-error">
          {saveError.message ?? t("saveFailed")}
        </p>
      )}
    </section>
  );
}
