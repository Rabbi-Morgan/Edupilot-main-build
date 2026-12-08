// Creates a brand-new, empty database for one test file, runs every migration on it,
// and drops it afterwards. Tests never touch the real development data.
import { randomBytes } from "node:crypto";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import postgres from "postgres";
import { readEnv } from "@/config/env";
import { createDb, type Db } from "@/db/client";

export type TestDatabase = {
  db: Db;
  sql: postgres.Sql;
  name: string;
  drop: () => Promise<void>;
};

export async function createTestDatabase({ runMigrations = true } = {}): Promise<TestDatabase> {
  const baseUrl = readEnv().DATABASE_URL;
  const name = `edupilot_test_${randomBytes(4).toString("hex")}`;

  const admin = postgres(baseUrl, { max: 1, onnotice: () => {} });
  await admin.unsafe(`create database ${name}`);

  const url = new URL(baseUrl);
  url.pathname = `/${name}`;
  const { db, sql } = createDb(url.toString());

  if (runMigrations) {
    await migrate(db, { migrationsFolder: "drizzle" });
  }

  return {
    db,
    sql,
    name,
    drop: async () => {
      await sql.end();
      await admin.unsafe(`drop database if exists ${name} with (force)`);
      await admin.end();
    },
  };
}
