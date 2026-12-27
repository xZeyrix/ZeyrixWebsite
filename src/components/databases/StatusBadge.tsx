"use client";

import { useTranslations } from "next-intl";
import type { DatabaseStatus } from "@/src/types/database";
import { Badge } from "./fields";

const TONES = {
  active: "success",
  provisioning: "warning",
  limited: "warning",
  stopping: "warning",
  stopped: "error",
} as const;

export function StatusBadge({ status }: { status: DatabaseStatus }) {
  const t = useTranslations("databases");
  return <Badge tone={TONES[status]}>{t(`status_${status}`)}</Badge>;
}
