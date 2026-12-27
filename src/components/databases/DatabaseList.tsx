"use client";

import { useTranslations } from "next-intl";
import DatabaseIcon from "@/src/icons/database.svg";
import SparklesIcon from "@/src/icons/sparkles.svg";
import PlusIcon from "@/src/icons/plus.svg";
import ArrowIcon from "@/src/icons/arrowBasic.svg";
import type { DatabasesApi } from "@/src/hooks/useDatabases";
import { Badge, Button, Notice } from "./fields";
import { StatusBadge } from "./StatusBadge";
import { useRoleName } from "./useRoleName";

type Props = {
  api: DatabasesApi;
  onOpen: (databaseId: string) => void;
  onConnect: () => void;
  onCreateWithAgent: () => void;
};

export function DatabaseList({
  api,
  onOpen,
  onConnect,
  onCreateWithAgent,
}: Props) {
  const t = useTranslations("databases");
  const roleName = useRoleName();
  const { databases, loading, loadError } = api;

  return (
    <div className="flex flex-col gap-6">
      <p className="text-body-sm text-foreground-muted">{t("listSubtitle")}</p>

      <div className="flex flex-col gap-3 sm:flex-row">
        <Button variant="primary" onClick={onConnect}>
          <PlusIcon className="size-3" />
          {t("connect")}
        </Button>
        <Button variant="secondary" onClick={onCreateWithAgent}>
          <SparklesIcon className="size-4" />
          {t("createWithAgent")}
        </Button>
      </div>
      <p className="-mt-3 text-caption text-foreground-muted">
        {t("createWithAgentHint")}
      </p>

      {loading && databases.length === 0 && !loadError && (
        <div
          role="status"
          className="flex items-center justify-center gap-3 py-10 text-body-sm text-foreground-muted"
        >
          <span className="size-4 animate-spin rounded-full border-2 border-border border-t-primary" />
          {t("loading")}
        </div>
      )}

      {loadError && (
        <div className="flex flex-col items-start gap-3">
          <Notice>{loadError.message ?? t("loadFailed")}</Notice>
          <Button variant="secondary" onClick={() => void api.reload()}>
            {t("retry")}
          </Button>
        </div>
      )}

      {!loading && !loadError && databases.length === 0 && (
        <div className="flex flex-col items-center gap-2 rounded-xl border border-dashed border-border px-6 py-10 text-center">
          <DatabaseIcon className="size-6 text-foreground-muted" />
          <p className="text-body text-foreground">{t("emptyTitle")}</p>
          <p className="max-w-sm text-body-sm text-foreground-muted">
            {t("emptyText")}
          </p>
        </div>
      )}

      {databases.length > 0 && (
        <ul className="flex flex-col gap-2">
          {databases.map((database) => (
            <li key={database.id}>
              <button
                type="button"
                onClick={() => onOpen(database.id)}
                className="
                  group flex w-full items-center gap-3 rounded-xl border border-border
                  bg-background px-4 py-3 text-left
                  hover:cursor-pointer hover:bg-elevated
                "
              >
                <DatabaseIcon className="size-4 shrink-0 text-foreground-muted" />
                <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <span className="truncate text-h4 text-foreground">
                      {database.name}
                    </span>
                    <Badge
                      tone={database.source === "managed" ? "primary" : "neutral"}
                    >
                      {t(`source_${database.source}`)}
                    </Badge>
                    <Badge>{t(`engine_${database.engine}`)}</Badge>
                    {database.status !== "active" && (
                      <StatusBadge status={database.status} />
                    )}
                  </div>
                  <p className="truncate text-caption text-foreground-muted">
                    {database.description ?? t("noDescription")}
                  </p>
                </div>
                <span className="hidden shrink-0 text-caption text-foreground-muted sm:inline">
                  {roleName(database.role)}
                </span>
                <ArrowIcon className="size-3 shrink-0 text-foreground-muted group-hover:text-foreground" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
