"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import type { DatabasePermission } from "@/src/types/database";

const COLLAPSED_COUNT = 6;

/** The permissions of a role as chips; "all" is shown as one "full access" chip. */
export function PermissionChips({
  permissions,
}: {
  permissions: DatabasePermission[];
}) {
  const t = useTranslations("databases");
  const [expanded, setExpanded] = useState(false);

  const full = permissions.some(
    (permission) => permission.key === "all" && permission.table === null,
  );
  if (full) {
    return (
      <span className="inline-flex w-fit rounded-md bg-primary-surface px-2 py-1 text-caption text-primary">
        {t("permissionsAll")}
      </span>
    );
  }

  if (permissions.length === 0) {
    return (
      <span className="text-caption text-foreground-muted">
        {t("permissionsNone")}
      </span>
    );
  }

  const visible = expanded
    ? permissions
    : permissions.slice(0, COLLAPSED_COUNT);
  const hidden = permissions.length - visible.length;

  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {visible.map((permission) => (
        <span
          key={`${permission.key}:${permission.table ?? ""}`}
          className="rounded-md bg-elevated px-2 py-1 font-mono text-caption text-foreground-secondary"
        >
          {permission.table
            ? `${permission.key} · ${permission.table}`
            : permission.key}
        </span>
      ))}
      {(hidden > 0 || expanded) &&
        permissions.length > COLLAPSED_COUNT && (
          <button
            type="button"
            onClick={() => setExpanded((value) => !value)}
            className="rounded-md px-2 py-1 text-caption text-primary hover:cursor-pointer hover:underline"
          >
            {expanded ? t("showLess") : t("showMore", { count: hidden })}
          </button>
        )}
    </div>
  );
}
