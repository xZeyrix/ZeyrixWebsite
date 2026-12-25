// What the backend says about plans (`GET /v1/plans`, `/v1/subscription`, `/v1/privacy`). The numbers are the
// backend's: the interface never hard-codes a limit, so changing a plan there changes the page here.

export type PlanId = "free" | "plus" | "pro" | "max";

export type TrainingPolicy = "may_train" | "can_opt_out" | "never";

export interface PlanInfo {
  id: PlanId;
  credits: number;
  period: "week" | "month";
  canCreateManagedDatabases: boolean;
  maxManagedDatabases: number;
  maxTotalDatabases: number;
  maxParallelTasks: number;
  rateLimitMultiplier: number;
  paidModels: boolean;
  training: TrainingPolicy;
  personalDataHidden: boolean;
}

export interface CreditsInfo {
  granted: number;
  used: number;
  left: number;
  periodStart: string;
  periodEnd: string;
}

export interface Subscription {
  plan: PlanInfo;
  source: "free" | "invite" | "admin" | "payment";
  planEndsAt: string | null;
  cancelAtPeriodEnd: boolean;
  /** Null for an administrator: nothing limits them. */
  credits: CreditsInfo | null;
  anonymous: boolean;
}

export interface PrivacySettings {
  plan: PlanId;
  trainingOptOut: boolean;
  canOptOutOfTraining: boolean;
  trainingModelsAllowed: boolean;
  personalDataHidden: boolean;
  loggingFallbackOptOut: boolean;
}

export const PLAN_ORDER: readonly PlanId[] = ["free", "plus", "pro", "max"];
