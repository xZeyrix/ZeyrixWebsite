"use client";

import { useState, type ReactNode } from "react";
import { useLocale, useTranslations } from "next-intl";
import type { DatabasesApi } from "@/src/hooks/useDatabases";
import {
  DB_PERMISSION,
  hasDatabasePermission,
  isDatabaseOwner,
} from "@/src/lib/databases";
import { formatDate } from "@/src/lib/formatDate";
import type { Database } from "@/src/types/database";
import { DatabaseMembers } from "./DatabaseMembers";
import { Badge, Button, Notice, TextField } from "./fields";
import { PermissionChips } from "./PermissionChips";
import { StatusBadge } from "./StatusBadge";
import { useErrorText } from "./useErrorText";
import { useRoleName } from "./useRoleName";

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-3">
      <h3 className="text-overline text-foreground-muted">{title}</h3>
      {children}
    </section>
  );
}

function InfoRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-0.5 sm:flex-row sm:items-baseline sm:gap-4">
      <dt className="text-body-sm text-foreground-muted sm:w-40 sm:shrink-0">
        {label}
      </dt>
      <dd className="min-w-0 break-words text-body-sm text-foreground">
        {children}
      </dd>
    </div>
  );
}

type Props = {
  database: Database;
  api: DatabasesApi;
  onEdit: () => void;
  /** The database is gone for this user (deleted, disconnected or left). */
  onGone: () => void;
};

export function DatabaseDetails({ database, api, onEdit, onGone }: Props) {
  const t = useTranslations("databases");
  const locale = useLocale();
  const errorText = useErrorText();
  const roleName = useRoleName();

  const isOwner = isDatabaseOwner(database);
  const isExternal = database.source === "external";
  const canUpdate = hasDatabasePermission(database, DB_PERMISSION.update);
  const canDelete = hasDatabasePermission(database, DB_PERMISSION.delete);
  const canManageAccess = hasDatabasePermission(
    database,
    DB_PERMISSION.accessManage,
  );
  // A member who may not manage access can only remove themselves; the
  // backend asks a manager for their own id for that, which is not known here.
  const canLeave = !isOwner && !canManageAccess;
  const showMembers = database.members !== null || canManageAccess;

  const [confirming, setConfirming] = useState<"delete" | "leave" | null>(null);
  const [typedName, setTypedName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const hasConnection =
    database.host !== null ||
    database.databaseName !== null ||
    database.username !== null;

  const created = database.createdAt
    ? formatDate(database.createdAt, locale, { style: "medium" })
    : null;

  // Deleting a managed database destroys its data, so the name must be typed.
  const needsTypedName = confirming === "delete" && !isExternal;
  const confirmReady = !needsTypedName || typedName === database.name;

  async function confirm() {
    if (busy || !confirmReady) return;
    setBusy(true);
    setError(null);
    const result =
      confirming === "leave"
        ? await api.removeMember(database.id, null)
        : await api.remove(database.id);
    setBusy(false);

    if (result.ok) {
      onGone();
      return;
    }
    setError(errorText(result));
  }

  function cancelConfirm() {
    setConfirming(null);
    setTypedName("");
    setError(null);
  }

  const deleteTitle = isExternal ? t("disconnectTitle") : t("deleteTitle");
  const deleteText = isExternal ? t("disconnectText") : t("deleteText");

  return (
    <div className="flex flex-col gap-7">
      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="break-all text-h3 text-foreground">{database.name}</h2>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <Badge tone={isExternal ? "neutral" : "primary"}>
            {t(isExternal ? "source_external" : "source_managed")}
          </Badge>
          <Badge>{t(`engine_${database.engine}`)}</Badge>
          <StatusBadge status={database.status} />
          <Badge>{roleName(database.role)}</Badge>
        </div>
        <p className="text-body-sm text-foreground-secondary">
          {database.description || (
            <span className="text-foreground-muted">{t("noDescription")}</span>
          )}
        </p>
      </div>

      {canUpdate && (
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" onClick={onEdit}>
            {t("edit")}
          </Button>
        </div>
      )}

      <Section title={t("sectionConnection")}>
        <dl className="flex flex-col gap-2.5 rounded-xl border border-border p-4">
          <InfoRow label={t("fieldEngine")}>
            {t(`engine_${database.engine}`)}
          </InfoRow>

          {isExternal && hasConnection ? (
            <>
              {database.host !== null && (
                <InfoRow label={t("fieldHost")}>
                  <span className="font-mono">
                    {database.host}
                    {database.port !== null && `:${database.port}`}
                  </span>
                </InfoRow>
              )}
              {database.databaseName !== null && (
                <InfoRow label={t("fieldDatabaseName")}>
                  <span className="font-mono">{database.databaseName}</span>
                </InfoRow>
              )}
              {database.username !== null && (
                <InfoRow label={t("fieldUsername")}>
                  <span className="font-mono">{database.username}</span>
                </InfoRow>
              )}
              <InfoRow label={t("fieldPassword")}>
                <span className="text-foreground-muted">
                  {t("passwordStored")}
                </span>
              </InfoRow>
            </>
          ) : isExternal ? (
            <p className="text-body-sm text-foreground-muted">
              {t("connectionHidden")}
            </p>
          ) : null}

          {!isExternal && database.reservedSpaceMegabytes !== null && (
            <InfoRow label={t("labelSpace")}>
              {t("spaceValue", { mb: database.reservedSpaceMegabytes })}
            </InfoRow>
          )}
          {created && <InfoRow label={t("labelCreated")}>{created}</InfoRow>}
        </dl>
      </Section>

      <Section title={t("sectionAccess")}>
        <div className="flex flex-col gap-2.5 rounded-xl border border-border p-4">
          <p className="text-body-sm text-foreground-secondary">
            {t("yourRole", { role: roleName(database.role) })}
          </p>
          <PermissionChips permissions={database.permissions} />
        </div>
      </Section>

      {showMembers && (
        <Section title={t("sectionMembers")}>
          <DatabaseMembers database={database} api={api} />
        </Section>
      )}

      {(canDelete || canLeave) && (
        <Section title={t("sectionDanger")}>
          <div className="flex flex-col gap-4 rounded-xl border border-error/40 p-4">
            {confirming === null ? (
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex flex-col gap-0.5">
                  <p className="text-body-sm text-foreground">
                    {canDelete ? deleteTitle : t("leaveTitle")}
                  </p>
                  <p className="text-caption text-foreground-muted">
                    {canDelete ? deleteText : t("leaveText")}
                  </p>
                </div>
                <Button
                  variant="danger"
                  className="shrink-0"
                  onClick={() => setConfirming(canDelete ? "delete" : "leave")}
                >
                  {canDelete
                    ? isExternal
                      ? t("disconnect")
                      : t("delete")
                    : t("leave")}
                </Button>
              </div>
            ) : (
              <div className="flex flex-col gap-4">
                <p className="text-body-sm text-foreground">
                  {confirming === "leave"
                    ? t("leaveConfirm", { name: database.name })
                    : isExternal
                      ? t("disconnectConfirm", { name: database.name })
                      : t("deleteConfirm", { name: database.name })}
                </p>

                {needsTypedName && (
                  <TextField
                    label={t("typeNameToConfirm", { name: database.name })}
                    value={typedName}
                    autoComplete="off"
                    autoCapitalize="none"
                    spellCheck={false}
                    disabled={busy}
                    onChange={(event) => setTypedName(event.target.value)}
                  />
                )}

                {error && <Notice>{error}</Notice>}

                <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
                  <Button
                    variant="ghost"
                    disabled={busy}
                    onClick={cancelConfirm}
                  >
                    {t("cancel")}
                  </Button>
                  <Button
                    variant="danger"
                    busy={busy}
                    disabled={!confirmReady}
                    onClick={() => void confirm()}
                  >
                    {confirming === "leave"
                      ? t("leave")
                      : isExternal
                        ? t("disconnect")
                        : t("delete")}
                  </Button>
                </div>
              </div>
            )}
          </div>
        </Section>
      )}
    </div>
  );
}
