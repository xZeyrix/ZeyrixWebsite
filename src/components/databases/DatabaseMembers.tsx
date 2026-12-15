"use client";

import { useState, type FormEvent } from "react";
import { useTranslations } from "next-intl";
import CopyIcon from "@/src/icons/copy.svg";
import CheckIcon from "@/src/icons/check.svg";
import type { DatabasesApi } from "@/src/hooks/useDatabases";
import {
  DB_PERMISSION,
  hasDatabasePermission,
  isUuid,
  shortId,
} from "@/src/lib/databases";
import type { Database } from "@/src/types/database";
import { Button, Notice, SelectField, TextField } from "./fields";
import { PermissionChips } from "./PermissionChips";
import { useErrorText } from "./useErrorText";
import { useRoleName } from "./useRoleName";

function CopyIdButton({ id }: { id: string }) {
  const t = useTranslations("databases");
  const [copied, setCopied] = useState(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(id);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      // Clipboard access can be denied; the short id stays selectable.
    }
  }

  return (
    <button
      type="button"
      onClick={() => void copy()}
      title={copied ? t("copied") : t("copyId")}
      aria-label={copied ? t("copied") : t("copyId")}
      className="shrink-0 rounded-md p-1.5 text-foreground-muted hover:cursor-pointer hover:bg-elevated hover:text-foreground"
    >
      {copied ? (
        <CheckIcon className="size-3.5 text-success" />
      ) : (
        <CopyIcon className="size-3.5" />
      )}
    </button>
  );
}

function IdLabel({ id }: { id: string }) {
  return (
    <span
      title={id}
      className="font-mono text-body-sm text-foreground-secondary"
    >
      {shortId(id)}…
    </span>
  );
}

type Props = {
  database: Database;
  api: DatabasesApi;
};

export function DatabaseMembers({ database, api }: Props) {
  const t = useTranslations("databases");
  const errorText = useErrorText();
  const roleName = useRoleName();

  const canManage = hasDatabasePermission(database, DB_PERMISSION.accessManage);
  const roles = database.roles ?? [];
  const members = database.members ?? [];

  const [userId, setUserId] = useState("");
  const [roleId, setRoleId] = useState("");
  const [submitted, setSubmitted] = useState(false);
  const [adding, setAdding] = useState(false);
  const [confirmingId, setConfirmingId] = useState<string | null>(null);
  const [removingId, setRemovingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const defaultRoleId =
    roles.find((role) => role.name === "Reader")?.id ?? roles[0]?.id ?? "";
  const effectiveRoleId = roleId || defaultRoleId;
  const selectedRole = roles.find((role) => role.id === effectiveRoleId);

  const cleanedUserId = userId.trim();
  const userIdError =
    submitted && !isUuid(cleanedUserId) ? t("errUserId") : null;

  async function add(event: FormEvent) {
    event.preventDefault();
    if (adding) return;
    setSubmitted(true);
    setError(null);
    if (!isUuid(cleanedUserId) || !effectiveRoleId) return;

    setAdding(true);
    const result = await api.addMember(
      database.id,
      cleanedUserId.toLowerCase(),
      effectiveRoleId,
    );
    setAdding(false);

    if (result.ok) {
      setUserId("");
      setSubmitted(false);
      return;
    }
    setError(errorText(result));
  }

  async function remove(memberId: string) {
    setRemovingId(memberId);
    setError(null);
    const result = await api.removeMember(database.id, memberId);
    setRemovingId(null);
    setConfirmingId(null);
    if (!result.ok) setError(errorText(result));
  }

  return (
    <div className="flex flex-col gap-4">
      <ul className="flex flex-col divide-y divide-border rounded-xl border border-border">
        {database.ownerId && (
          <li className="flex items-center justify-between gap-3 px-3 py-2.5">
            <div className="flex min-w-0 items-center gap-1">
              <IdLabel id={database.ownerId} />
              <CopyIdButton id={database.ownerId} />
            </div>
            <span className="text-caption text-primary">
              {t("role_owner")}
            </span>
          </li>
        )}

        {members.length === 0 && (
          <li className="px-3 py-3 text-body-sm text-foreground-muted">
            {t("membersEmpty")}
          </li>
        )}

        {members.map((member) => {
          const role = roles.find((item) => item.id === member.roleId);
          const isConfirming = confirmingId === member.userId;
          const isRemoving = removingId === member.userId;

          return (
            <li
              key={member.userId}
              className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 px-3 py-2.5"
            >
              <div className="flex min-w-0 items-center gap-1">
                <IdLabel id={member.userId} />
                <CopyIdButton id={member.userId} />
              </div>

              <div className="flex items-center gap-2">
                <span className="text-caption text-foreground-muted">
                  {role ? roleName(role.name) : t("roleUnknown")}
                </span>

                {canManage &&
                  (isConfirming ? (
                    <>
                      <Button
                        variant="danger"
                        busy={isRemoving}
                        onClick={() => void remove(member.userId)}
                        size="sm"
                      >
                        {t("removeConfirm")}
                      </Button>
                      <Button
                        variant="ghost"
                        disabled={isRemoving}
                        onClick={() => setConfirmingId(null)}
                        size="sm"
                      >
                        {t("cancel")}
                      </Button>
                    </>
                  ) : (
                    <Button
                      variant="ghost"
                      onClick={() => setConfirmingId(member.userId)}
                      size="sm"
                    >
                      {t("removeMember")}
                    </Button>
                  ))}
              </div>
            </li>
          );
        })}
      </ul>

      {canManage && (
        <form
          onSubmit={add}
          noValidate
          autoComplete="off"
          className="flex flex-col gap-4 rounded-xl border border-border p-4"
        >
          <h4 className="text-h4 text-foreground">{t("addMemberTitle")}</h4>

          {roles.length === 0 ? (
            <p className="text-body-sm text-foreground-muted">
              {t("noRolesInfo")}
            </p>
          ) : (
            <>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-[1fr_12rem]">
                <TextField
                  label={t("userIdLabel")}
                  hint={t("userIdHint")}
                  error={userIdError}
                  value={userId}
                  autoComplete="off"
                  autoCapitalize="none"
                  spellCheck={false}
                  placeholder="00000000-0000-0000-0000-000000000000"
                  disabled={adding}
                  onChange={(event) => setUserId(event.target.value)}
                />
                <SelectField
                  label={t("roleLabel")}
                  value={effectiveRoleId}
                  disabled={adding}
                  options={roles.map((role) => ({
                    value: role.id,
                    label: roleName(role.name),
                  }))}
                  onChange={setRoleId}
                />
              </div>

              {selectedRole && (
                <div className="flex flex-col gap-1.5">
                  <p className="text-caption text-foreground-muted">
                    {t("rolePermissionsHint")}
                  </p>
                  <PermissionChips
                    key={selectedRole.id}
                    permissions={selectedRole.permissions}
                  />
                </div>
              )}

              <div className="flex justify-end">
                <Button type="submit" variant="primary" busy={adding}>
                  {adding ? t("adding") : t("addMember")}
                </Button>
              </div>
            </>
          )}
        </form>
      )}

      {error && <Notice>{error}</Notice>}
    </div>
  );
}
