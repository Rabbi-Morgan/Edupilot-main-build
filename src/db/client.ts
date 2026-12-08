// The one Postgres connection pool for the app. Server-only.
// Do NOT query tenant tables with this directly: use withSchool() from ./tenant.ts.
// Direct use is only for migrations, the health check and test setup.
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { getEnv } from "@/config/env";
import * as schema from "./schema";

export function createDb(url: string) {
  const sql = postgres(url, {
    max: 5,
    // The Supabase pooler (and home routers) silently drop connections that sit idle,
    // and the next query on one fails with ECONNRESET. Close idle connections ourselves
    // first, and replace every connection after 30 minutes.
    idle_timeout: 20,
    max_lifetime: 60 * 30,
  });
  return { db: drizzle(sql, { schema }), sql };
}

export type Db = ReturnType<typeof createDb>["db"];
// A transaction from db.transaction(...). Functions that work both inside and outside a
// transaction accept DbOrTx.
export type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];
export type DbOrTx = Db | Tx;

// Next.js dev reloads modules on every edit; keeping the pool on globalThis
// stops each reload from opening a new set of connections.
const globalForDb = globalThis as unknown as { edupilotDb?: Db };

export function getDb(): Db {
  globalForDb.edupilotDb ??= createDb(getEnv().DATABASE_URL).db;
  return globalForDb.edupilotDb;
}
