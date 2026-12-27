"use client";

import { useCallback, useEffect, useState } from "react";
import {
  fetchPlans,
  fetchPrivacy,
  fetchSubscription,
  setLoggingFallbackOptOut,
  setTrainingOptOut,
} from "../lib/plansApi";
import type { ApiResult } from "../lib/databasesApi";
import type { PlanInfo, PrivacySettings, Subscription } from "../types/plans";

/**
 * The plans (for everybody) and, once the user is signed in, their own plan, credits and privacy choice.
 * The plans are loaded without a session, so the page can show them to a visitor too.
 */
export function usePlansData(authenticated: boolean) {
  const [plans, setPlans] = useState<PlanInfo[] | null>(null);
  const [plansFailed, setPlansFailed] = useState(false);

  const [subscription, setSubscription] = useState<Subscription | null>(null);
  const [privacy, setPrivacy] = useState<PrivacySettings | null>(null);
  const [accountFailed, setAccountFailed] = useState(false);

  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<{ message: string | null } | null>(null);

  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;

    void fetchPlans().then((result) => {
      if (!active) return;
      if (result.ok) {
        setPlans(result.data);
        setPlansFailed(false);
      } else {
        setPlansFailed(true);
      }
    });

    return () => {
      active = false;
    };
  }, [attempt]);

  useEffect(() => {
    if (!authenticated) return;
    let active = true;

    void Promise.all([fetchSubscription(), fetchPrivacy()]).then(([subscriptionResult, privacyResult]) => {
      if (!active) return;
      if (subscriptionResult.ok && privacyResult.ok) {
        setSubscription(subscriptionResult.data);
        setPrivacy(privacyResult.data);
        setAccountFailed(false);
      } else {
        setAccountFailed(true);
      }
    });

    return () => {
      active = false;
    };
  }, [authenticated, attempt]);

  const retry = useCallback(() => {
    setPlansFailed(false);
    setAccountFailed(false);
    setAttempt((value) => value + 1);
  }, []);

  const savePrivacy = useCallback(async (request: Promise<ApiResult<PrivacySettings>>) => {
    setSaving(true);
    setSaveError(null);
    const result = await request;
    setSaving(false);

    if (result.ok) {
      setPrivacy(result.data);
    } else {
      setSaveError({ message: result.message });
    }
  }, []);

  const changeTrainingOptOut = useCallback(
    (optOut: boolean) => savePrivacy(setTrainingOptOut(optOut)),
    [savePrivacy],
  );
  const changeLoggingFallbackOptOut = useCallback(
    (optOut: boolean) => savePrivacy(setLoggingFallbackOptOut(optOut)),
    [savePrivacy],
  );

  return {
    plans,
    plansFailed,
    subscription,
    privacy,
    accountFailed,
    saving,
    saveError,
    retry,
    changeTrainingOptOut,
    changeLoggingFallbackOptOut,
  };
}
