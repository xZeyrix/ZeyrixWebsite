export type DatabaseEngine = "postgresql" | "mysql";
export type DatabaseSource = "managed" | "external";
export type DatabaseStatus =
  | "provisioning"
  | "active"
  | "limited"
  | "stopping"
  | "stopped";

/** One permission of a role. `table` is null when it applies to the whole database. */
export type DatabasePermission = {
  key: string;
  table: string | null;
};

export type DatabaseRole = {
  id: string;
  name: string;
  permissions: DatabasePermission[];
};

/** A user who was given a role in a database (the owner is not a member). */
export type DatabaseMember = {
  userId: string;
  roleId: string;
};

/**
 * A database the user can reach, with the user's own role in it. The password
 * is never part of it: the backend does not return it, not even to the owner.
 *
 * What is filled depends on the user's permissions:
 * - `roles` and `members` only with "access.read" (or for the owner);
 * - the connection data (`databaseName`, `host`, `port`, `username`) only with
 *   "database.read" (or for the owner).
 */
export type Database = {
  id: string;
  name: string;
  description: string | null;
  engine: DatabaseEngine;
  source: DatabaseSource;
  status: DatabaseStatus;
  reservedSpaceMegabytes: number | null;
  ownerId: string;
  createdAt: string | null;
  updatedAt: string | null;
  version: number;
  role: string;
  permissions: DatabasePermission[];
  roles: DatabaseRole[] | null;
  members: DatabaseMember[] | null;
  databaseName: string | null;
  host: string | null;
  port: number | null;
  username: string | null;
};

/** Connection data of an external database, as the user typed it. */
export type ExternalConnectionInput = {
  engine: DatabaseEngine;
  databaseName: string;
  host: string;
  port: number;
  username: string;
  password: string;
};

export type RegisterExternalInput = ExternalConnectionInput & {
  name: string;
  description: string | null;
};

export type EditDatabaseInput = {
  databaseId: string;
  newName?: string;
  newDescription?: string;
  newDatabaseName?: string;
  newHost?: string;
  newPort?: number;
  newUsername?: string;
  /** The current password: the backend demands it to change host, port or username. */
  password?: string;
  newPassword?: string;
};

export type RegisteredDatabase = {
  id: string;
  name: string;
  engine: DatabaseEngine;
  source: DatabaseSource;
};
