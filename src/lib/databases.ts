import type {
  Database,
  DatabaseEngine,
  DatabaseMember,
  DatabasePermission,
  DatabaseRole,
  DatabaseSource,
  DatabaseStatus,
} from "../types/database";

/** Permission keys the backend checks for the actions of this interface. */
export const DB_PERMISSION = {
  read: "database.read",
  update: "database.update",
  delete: "database.delete",
  accessRead: "access.read",
  accessManage: "access.manage",
} as const;

export const DEFAULT_PORT: Record<DatabaseEngine, number> = {
  postgresql: 5432,
  mysql: 3306,
};

export const DATABASE_NAME_PATTERN = /^[a-z][a-z0-9_]*$/;
const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isUuid(value: string): boolean {
  return UUID_PATTERN.test(value.trim());
}

/** The first block of a UUID: enough to tell users apart in a list. */
export function shortId(id: string): string {
  return id.split("-")[0] ?? id;
}

/**
 * Mirrors the backend rule: a permission counts only when it is not limited to
 * a table and is either "all" or exactly the key asked for. The backend is the
 * source of truth, this only decides which controls to show.
 */
export function hasDatabasePermission(
  database: Pick<Database, "permissions">,
  key: string,
): boolean {
  return database.permissions.some(
    (permission) =>
      permission.table === null &&
      (permission.key === "all" || permission.key === key),
  );
}

export function isDatabaseOwner(database: Pick<Database, "role">): boolean {
  return database.role === "Owner";
}

type Raw = Record<string, unknown>;

function isRecord(value: unknown): value is Raw {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** The backend answers in snake_case here, but accept camelCase too. */
function pick(raw: Raw, snake: string, camel: string): unknown {
  return raw[snake] !== undefined ? raw[snake] : raw[camel];
}

function asString(value: unknown): string | null {
  return typeof value === "string" ? value : null;
}

function asNumber(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function normalizePermissions(value: unknown): DatabasePermission[] {
  if (!Array.isArray(value)) return [];
  const result: DatabasePermission[] = [];
  for (const item of value) {
    if (!isRecord(item)) continue;
    const key = asString(item.key);
    if (key === null) continue;
    result.push({ key, table: asString(item.table) });
  }
  return result;
}

function normalizeRoles(value: unknown): DatabaseRole[] | null {
  if (!Array.isArray(value)) return null;
  const result: DatabaseRole[] = [];
  for (const item of value) {
    if (!isRecord(item)) continue;
    const id = asString(item.id);
    const name = asString(item.name);
    if (id === null || name === null) continue;
    result.push({
      id,
      name,
      permissions: normalizePermissions(item.permissions),
    });
  }
  return result;
}

function normalizeMembers(value: unknown): DatabaseMember[] | null {
  if (!Array.isArray(value)) return null;
  const result: DatabaseMember[] = [];
  for (const item of value) {
    if (!isRecord(item)) continue;
    const userId = asString(item.id) ?? asString(pick(item, "user_id", "userId"));
    const roleId = asString(pick(item, "role_id", "roleId"));
    if (userId === null || roleId === null) continue;
    result.push({ userId, roleId });
  }
  return result;
}

const ENGINES: readonly DatabaseEngine[] = ["postgresql", "mysql"];
const SOURCES: readonly DatabaseSource[] = ["managed", "external"];
const STATUSES: readonly DatabaseStatus[] = [
  "provisioning",
  "active",
  "limited",
  "stopping",
  "stopped",
];

function oneOf<T extends string>(
  value: unknown,
  allowed: readonly T[],
  fallback: T,
): T {
  return allowed.find((item) => item === value) ?? fallback;
}

export function normalizeDatabase(raw: unknown): Database | null {
  if (!isRecord(raw)) return null;
  const id = asString(raw.id);
  const name = asString(raw.name);
  if (id === null || name === null) return null;

  return {
    id,
    name,
    description: asString(raw.description),
    engine: oneOf(raw.engine, ENGINES, "postgresql"),
    source: oneOf(raw.source, SOURCES, "external"),
    status: oneOf(raw.status, STATUSES, "active"),
    reservedSpaceMegabytes: asNumber(
      pick(raw, "reserved_space_megabytes", "reservedSpaceMegabytes"),
    ),
    ownerId: asString(pick(raw, "owner_id", "ownerId")) ?? "",
    createdAt: asString(pick(raw, "created_at", "createdAt")),
    updatedAt: asString(pick(raw, "updated_at", "updatedAt")),
    version: asNumber(raw.version) ?? 0,
    role: asString(raw.role) ?? "",
    permissions: normalizePermissions(raw.permissions),
    roles: normalizeRoles(pick(raw, "roles_permissions", "rolesPermissions")),
    members: normalizeMembers(raw.memberships),
    databaseName: asString(pick(raw, "database_name", "databaseName")),
    host: asString(raw.host),
    port: asNumber(raw.port),
    username: asString(raw.username),
  };
}

export function normalizeDatabases(raw: unknown): Database[] {
  if (!Array.isArray(raw)) return [];
  const result: Database[] = [];
  for (const item of raw) {
    const database = normalizeDatabase(item);
    if (database) result.push(database);
  }
  return result;
}
