// The one Postgres connection pool for the app. Server-only.
// Do NOT query tenant tables with this directly: use withSchool() from ./tenant.ts.
// Direct use is only for migrations, the health check and test setup.
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { getEnv } from "@/config/env";
import * as schema from "./schema";

export function createDb(url: string) {
  const sql = postgres(url, { max: 5 });
  return { db: drizzle(sql, { schema }), sql };
}

export type Db = ReturnType<typeof createDb>["db"];

// Next.js dev reloads modules on every edit; keeping the pool on globalThis
// stops each reload from opening a new set of connections.
const globalForDb = globalThis as unknown as { edupilotDb?: Db };

export function getDb(): Db {
  globalForDb.edupilotDb ??= createDb(getEnv().DATABASE_URL).db;
  return globalForDb.edupilotDb;
}
