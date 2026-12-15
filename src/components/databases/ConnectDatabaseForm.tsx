"use client";

import { useState, type FormEvent } from "react";
import { useTranslations } from "next-intl";
import type { DatabasesApi } from "@/src/hooks/useDatabases";
import { DEFAULT_PORT } from "@/src/lib/databases";
import type {
  DatabaseEngine,
  ExternalConnectionInput,
} from "@/src/types/database";
import {
  Button,
  Notice,
  SelectField,
  TextAreaField,
  TextField,
} from "./fields";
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
  api: DatabasesApi;
  onCancel: () => void;
  onConnected: (databaseId: string) => void;
};

export function ConnectDatabaseForm({ api, onCancel, onConnected }: Props) {
  const t = useTranslations("databases");
  const errorText = useErrorText();

  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [engine, setEngine] = useState<DatabaseEngine>("postgresql");
  const [host, setHost] = useState("");
  const [port, setPort] = useState(String(DEFAULT_PORT.postgresql));
  const [portEdited, setPortEdited] = useState(false);
  const [databaseName, setDatabaseName] = useState("");
  const [username, setUsername] = useState("");
  // The password lives only here, in this component's state: it is gone when
  // the form closes and is never put into a store, storage or a log.
  const [password, setPassword] = useState("");

  const [submitted, setSubmitted] = useState(false);
  const [saving, setSaving] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [check, setCheck] = useState<CheckState>({ status: "idle" });

  const errors: Record<string, ValidationError | null> = {
    name: validateName(name),
    host: validateHost(host.trim()),
    port: validatePort(port),
    databaseName: validateRequired(databaseName, 4096),
    username: validateRequired(username, 256),
    password: validateSecret(password),
  };
  const hasErrors = Object.values(errors).some(Boolean);
  const busy = saving || check.status === "checking";

  const shown = (field: string): string | null =>
    submitted && errors[field] ? t(errors[field]) : null;

  /** A change of anything the check depends on makes an old result stale. */
  function connectionChanged() {
    setCheck({ status: "idle" });
    setSubmitError(null);
  }

  function changeEngine(next: DatabaseEngine) {
    setEngine(next);
    // Follow the engine's usual port until the user has chosen their own.
    if (!portEdited) setPort(String(DEFAULT_PORT[next]));
    connectionChanged();
  }

  function connectionInput(): ExternalConnectionInput | null {
    const parsedPort = parsePort(port);
    if (
      parsedPort === null ||
      errors.host ||
      errors.databaseName ||
      errors.username ||
      errors.password
    ) {
      return null;
    }
    return {
      engine,
      host: host.trim(),
      port: parsedPort,
      databaseName,
      username,
      password,
    };
  }

  async function runCheck() {
    setSubmitted(true);
    setSubmitError(null);
    const input = connectionInput();
    if (!input) return;

    setCheck({ status: "checking" });
    const result = await api.checkExternal(input);
    setCheck(
      result.ok
        ? { status: "ok" }
        : { status: "failed", message: errorText(result) },
    );
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    setSubmitted(true);
    setSubmitError(null);
    if (hasErrors) return;

    const input = connectionInput();
    if (!input) return;

    setSaving(true);
    // The backend checks the connection itself before it saves anything.
    const result = await api.registerExternal({
      ...input,
      name,
      description: description.trim() ? description.trim() : null,
    });
    setSaving(false);

    if (result.ok) {
      onConnected(result.data.id);
      return;
    }
    setSubmitError(errorText(result));
  }

  return (
    <form
      onSubmit={submit}
      autoComplete="off"
      noValidate
      className="flex flex-col gap-5"
    >
      <p className="text-body-sm text-foreground-muted">{t("connectIntro")}</p>

      <div className="flex flex-col gap-4">
        <TextField
          label={t("fieldName")}
          hint={t("fieldNameHint")}
          error={shown("name")}
          value={name}
          maxLength={63}
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
          placeholder="orders_db"
          disabled={busy}
          onChange={(event) => setName(event.target.value.toLowerCase())}
        />

        <TextAreaField
          label={t("fieldDescription")}
          hint={t("fieldDescriptionHint")}
          value={description}
          maxLength={1000}
          disabled={busy}
          onChange={setDescription}
        />
      </div>

      <fieldset className="flex flex-col gap-4 rounded-xl border border-border p-4">
        <legend className="px-2 text-label text-foreground-muted">
          {t("sectionConnection")}
        </legend>

        <SelectField
          label={t("fieldEngine")}
          value={engine}
          disabled={busy}
          options={[
            { value: "postgresql", label: t("engine_postgresql") },
            { value: "mysql", label: t("engine_mysql") },
          ]}
          onChange={(value) => changeEngine(value as DatabaseEngine)}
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
            placeholder="db.example.com"
            disabled={busy}
            onChange={(event) => {
              setHost(event.target.value);
              connectionChanged();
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
              setPortEdited(true);
              connectionChanged();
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
            connectionChanged();
          }}
        />

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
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
              connectionChanged();
            }}
          />
          <TextField
            label={t("fieldPassword")}
            error={shown("password")}
            type="password"
            value={password}
            // "new-password" keeps the browser from filling in the password
            // of the Zeyrix account here.
            autoComplete="new-password"
            autoCapitalize="none"
            spellCheck={false}
            disabled={busy}
            onChange={(event) => {
              setPassword(event.target.value);
              connectionChanged();
            }}
          />
        </div>

        <p className="text-caption text-foreground-muted">
          {t("passwordNote")}
        </p>
      </fieldset>

      <Notice tone="info">{t("privilegesNote")}</Notice>

      {check.status === "ok" && <Notice tone="success">{t("checkOk")}</Notice>}
      {check.status === "failed" && <Notice>{check.message}</Notice>}
      {submitError && <Notice>{submitError}</Notice>}

      <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
        <Button variant="ghost" onClick={onCancel} disabled={saving}>
          {t("cancel")}
        </Button>
        <Button
          variant="secondary"
          onClick={() => void runCheck()}
          busy={check.status === "checking"}
          disabled={saving}
        >
          {check.status === "checking" ? t("checking") : t("checkConnection")}
        </Button>
        <Button type="submit" variant="primary" busy={saving} disabled={busy}>
          {saving ? t("connecting") : t("submitConnect")}
        </Button>
      </div>
    </form>
  );
}
