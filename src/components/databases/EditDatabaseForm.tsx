"use client";

import { useState, type FormEvent } from "react";
import { useTranslations } from "next-intl";
import type { DatabasesApi } from "@/src/hooks/useDatabases";
import type {
  Database,
  EditDatabaseInput,
  ExternalConnectionInput,
} from "@/src/types/database";
import { Button, Notice, TextAreaField, TextField } from "./fields";
import { useErrorText } from "./useErrorText";
import {
  parsePort,
  validateHost,
  validateName,
  validatePort,
  validateRequired,
  validateSecret,
  type ValidationError,
} from "./validation";

type CheckState =
  | { status: "idle" }
  | { status: "checking" }
  | { status: "ok" }
  | { status: "failed"; message: string };

type Props = {
  database: Database;
  api: DatabasesApi;
  onCancel: () => void;
  onSaved: () => void;
};

export function EditDatabaseForm({ database, api, onCancel, onSaved }: Props) {
  const t = useTranslations("databases");
  const errorText = useErrorText();

  const isExternal = database.source === "external";
  // Without the "database.read" permission the connection data is not sent,
  // so there is nothing to edit (and nothing to compare a change against).
  const connectionEditable =
    isExternal &&
    database.host !== null &&
    database.port !== null &&
    database.databaseName !== null &&
    database.username !== null;

  const [name, setName] = useState(database.name);
  const [description, setDescription] = useState(database.description ?? "");
  const [host, setHost] = useState(database.host ?? "");
  const [port, setPort] = useState(
    database.port !== null ? String(database.port) : "",
  );
  const [databaseName, setDatabaseName] = useState(database.databaseName ?? "");
  const [username, setUsername] = useState(database.username ?? "");
  // Both passwords live only in this component's state, never in a store.
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");

  const [submitted, setSubmitted] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [check, setCheck] = useState<CheckState>({ status: "idle" });
  const [offerSkip, setOfferSkip] = useState(false);

  const nameChanged = name !== database.name;
  const descriptionChanged =
    description.trim() !== (database.description ?? "").trim();
  const hostChanged = connectionEditable && host.trim() !== database.host;
  const portChanged =
    connectionEditable && parsePort(port) !== database.port;
  const usernameChanged = connectionEditable && username !== database.username;
  const databaseNameChanged =
    connectionEditable && databaseName !== database.databaseName;
  const newPasswordSet = isExternal && newPassword.length > 0;

  // The backend asks for the current password to change where it is sent.
  const needsCurrentPassword = hostChanged || portChanged || usernameChanged;
  const connectionTouched =
    hostChanged ||
    portChanged ||
    usernameChanged ||
    databaseNameChanged ||
    newPasswordSet;
  const changed =
    nameChanged || descriptionChanged || connectionTouched;

  const effectivePassword = newPassword || currentPassword;

  const errors: Record<string, ValidationError | null> = {
    name: validateName(name),
    host: connectionEditable ? validateHost(host.trim()) : null,
    port: connectionEditable ? validatePort(port) : null,
    databaseName: connectionEditable
      ? validateRequired(databaseName, 4096)
      : null,
    username: connectionEditable ? validateRequired(username, 256) : null,
    currentPassword: needsCurrentPassword
      ? validateSecret(currentPassword)
      : null,
    newPassword: newPasswordSet ? validateSecret(newPassword) : null,
  };
  const hasErrors = Object.values(errors).some(Boolean);
  const busy = saving || check.status === "checking";

  const shown = (field: string): string | null =>
    submitted && errors[field] ? t(errors[field]) : null;

  function touch() {
    setCheck({ status: "idle" });
    setOfferSkip(false);
    setError(null);
  }

  function connectionInput(): ExternalConnectionInput | null {
    const parsedPort = parsePort(port);
    if (!connectionEditable || parsedPort === null || !effectivePassword) {
      return null;
    }
    return {
      engine: database.engine,
      host: host.trim(),
      port: parsedPort,
      databaseName,
      username,
      password: effectivePassword,
    };
  }

  const canCheck =
    connectionEditable &&
    !errors.host &&
    !errors.port &&
    !errors.databaseName &&
    !errors.username &&
    effectivePassword.length > 0;

  async function runCheck(): Promise<boolean> {
    const input = connectionInput();
    if (!input) return false;
    setCheck({ status: "checking" });
    const result = await api.checkExternal(input);
    if (result.ok) {
      setCheck({ status: "ok" });
      return true;
    }
    setCheck({ status: "failed", message: errorText(result) });
    return false;
  }

  async function save(skipCheck: boolean) {
    setSaving(true);
    setError(null);

    const input: EditDatabaseInput = { databaseId: database.id };
    if (nameChanged) input.newName = name;
    if (descriptionChanged) input.newDescription = description.trim();
    if (hostChanged) input.newHost = host.trim();
    if (portChanged) input.newPort = parsePort(port) ?? undefined;
    if (usernameChanged) input.newUsername = username;
    if (databaseNameChanged) input.newDatabaseName = databaseName;
    if (needsCurrentPassword) input.password = currentPassword;
    if (newPasswordSet) input.newPassword = newPassword;

    const result = await api.edit(input);
    setSaving(false);

    if (result.ok) {
      onSaved();
      return;
    }
    setError(errorText(result));
    if (skipCheck) setOfferSkip(false);
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    setSubmitted(true);
    setError(null);
    if (hasErrors || !changed) return;

    // The backend does not test a changed connection, so a typo in the host
    // would break the database silently. Test it first when that is possible.
    if (connectionTouched && canCheck) {
      const ok = await runCheck();
      if (!ok) {
        setOfferSkip(true);
        return;
      }
    }
    await save(false);
  }

  return (
    <form
      onSubmit={submit}
      noValidate
      autoComplete="off"
      className="flex flex-col gap-5"
    >
      <div className="flex flex-col gap-4">
        <TextField
          label={t("fieldName")}
          hint={nameChanged ? undefined : t("fieldNameHint")}
          error={shown("name")}
          value={name}
          maxLength={63}
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
          disabled={busy}
          onChange={(event) => {
            setName(event.target.value.toLowerCase());
            touch();
          }}
        />
        {nameChanged && <Notice tone="info">{t("renameWarning")}</Notice>}

        <TextAreaField
          label={t("fieldDescription")}
          value={description}
          maxLength={1000}
          disabled={busy}
          onChange={(value) => {
            setDescription(value);
            touch();
          }}
        />
      </div>

      {isExternal && (
        <fieldset className="flex flex-col gap-4 rounded-xl border border-border p-4">
          <legend className="px-2 text-label text-foreground-muted">
            {t("sectionConnection")}
          </legend>

          {connectionEditable ? (
            <>
              <TextField
                label={t("fieldEngine")}
                hint={t("engineLocked")}
                value={t(`engine_${database.engine}`)}
                readOnly
                disabled
                onChange={() => {}}
              />

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-[1fr_8rem]">
                <TextField
                  label={t("fieldHost")}
                  error={shown("host")}
                  value={host}
                  autoComplete="off"
                  autoCapitalize="none"
                  spellCheck={false}
                  inputMode="url"
                  disabled={busy}
                  onChange={(event) => {
                    setHost(event.target.value);
                    touch();
                  }}
                />
                <TextField
                  label={t("fieldPort")}
                  error={shown("port")}
                  value={port}
                  inputMode="numeric"
                  autoComplete="off"
                  disabled={busy}
                  onChange={(event) => {
                    setPort(event.target.value.replace(/\D/g, "").slice(0, 5));
                    touch();
                  }}
                />
              </div>

              <TextField
                label={t("fieldDatabaseName")}
                error={shown("databaseName")}
                value={databaseName}
                autoComplete="off"
                autoCapitalize="none"
                spellCheck={false}
                disabled={busy}
                onChange={(event) => {
                  setDatabaseName(event.target.value);
                  touch();
                }}
              />

              <TextField
                label={t("fieldUsername")}
                error={shown("username")}
                value={username}
                autoComplete="off"
                autoCapitalize="none"
                spellCheck={false}
                disabled={busy}
                onChange={(event) => {
                  setUsername(event.target.value);
                  touch();
                }}
              />
            </>
          ) : (
            <p className="text-body-sm text-foreground-muted">
              {t("connectionHidden")}
            </p>
          )}

          {needsCurrentPassword && (
            <>
              <Notice tone="info">{t("connectionChangeNotice")}</Notice>
              <TextField
                label={t("currentPassword")}
                hint={t("currentPasswordHint")}
                error={shown("currentPassword")}
                type="password"
                value={currentPassword}
                autoComplete="new-password"
                autoCapitalize="none"
                spellCheck={false}
                disabled={busy}
                onChange={(event) => {
                  setCurrentPassword(event.target.value);
                  touch();
                }}
              />
            </>
          )}

          <TextField
            label={t("newPassword")}
            hint={t("newPasswordHint")}
            error={shown("newPassword")}
            type="password"
            value={newPassword}
            autoComplete="new-password"
            autoCapitalize="none"
            spellCheck={false}
            disabled={busy}
            onChange={(event) => {
              setNewPassword(event.target.value);
              touch();
            }}
          />
        </fieldset>
      )}

      {check.status === "ok" && <Notice tone="success">{t("checkOk")}</Notice>}
      {check.status === "failed" && <Notice>{check.message}</Notice>}
      {error && <Notice>{error}</Notice>}
      {submitted && !changed && !hasErrors && (
        <Notice tone="info">{t("noChanges")}</Notice>
      )}

      <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
        <Button variant="ghost" onClick={onCancel} disabled={saving}>
          {t("cancel")}
        </Button>
        {connectionEditable && (
          <Button
            variant="secondary"
            disabled={!canCheck || saving}
            busy={check.status === "checking"}
            onClick={() => void runCheck()}
          >
            {check.status === "checking" ? t("checking") : t("checkConnection")}
          </Button>
        )}
        {offerSkip && (
          <Button
            variant="secondary"
            disabled={saving}
            onClick={() => void save(true)}
          >
            {t("saveAnyway")}
          </Button>
        )}
        <Button type="submit" variant="primary" busy={saving} disabled={busy}>
          {saving ? t("saving") : t("saveChanges")}
        </Button>
      </div>
    </form>
  );
}
