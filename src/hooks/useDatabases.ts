"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  addDatabaseMember,
  checkExternalDatabase,
  deleteDatabase,
  editDatabase,
  fetchDatabases,
  registerExternalDatabase,
  removeDatabaseMember,
  type ApiResult,
} from "../lib/databasesApi";
import type {
  Database,
  EditDatabaseInput,
  ExternalConnectionInput,
  RegisterExternalInput,
  RegisteredDatabase,
} from "../types/database";

type LoadError = { message: string | null } | null;

/**
 * The databases of the current user plus the actions on them. It is meant to
 * live only while the databases overlay is open, so nothing the user typed
 * (passwords above all) outlives it. Every action that succeeds reloads the
 * list, so the interface always shows what the backend has.
 */
export function useDatabases() {
  const [databases, setDatabases] = useState<Database[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<LoadError>(null);
  const mountedRef = useRef(true);
  const requestRef = useRef(0);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  // Only the latest request may write: a slow older answer must not win.
  const settle = useCallback((request: number, result: ApiResult<Database[]>) => {
    if (!mountedRef.current || request !== requestRef.current) return;

    if (result.ok) {
      setDatabases(result.data);
      setLoadError(null);
    } else {
      setLoadError({ message: result.message });
    }
    setLoading(false);
  }, []);

  const refresh = useCallback(async () => {
    const request = ++requestRef.current;
    settle(request, await fetchDatabases());
  }, [settle]);

  useEffect(() => {
    const request = ++requestRef.current;
    void fetchDatabases().then((result) => settle(request, result));
  }, [settle]);

  const reload = useCallback(async () => {
    setLoading(true);
    await refresh();
  }, [refresh]);

  /** Runs a mutation and, when it worked, brings the list up to date. */
  const mutate = useCallback(
    async <T,>(action: () => Promise<ApiResult<T>>): Promise<ApiResult<T>> => {
      const result = await action();
      if (result.ok) await refresh();
      return result;
    },
    [refresh],
  );

  return {
    databases,
    loading,
    loadError,
    reload,
    checkExternal: (input: ExternalConnectionInput) =>
      checkExternalDatabase(input),
    registerExternal: (
      input: RegisterExternalInput,
    ): Promise<ApiResult<RegisteredDatabase>> =>
      mutate(() => registerExternalDatabase(input)),
    edit: (input: EditDatabaseInput) => mutate(() => editDatabase(input)),
    remove: (databaseId: string) => mutate(() => deleteDatabase(databaseId)),
    addMember: (databaseId: string, userId: string, roleId: string) =>
      mutate(() => addDatabaseMember(databaseId, userId, roleId)),
    removeMember: (databaseId: string, membershipId: string | null) =>
      mutate(() => removeDatabaseMember(databaseId, membershipId)),
  };
}

export type DatabasesApi = ReturnType<typeof useDatabases>;
