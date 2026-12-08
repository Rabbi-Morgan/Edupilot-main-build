// Used by the /health page. Runs `select 1` and reports how long it took.
// It touches no tenant table, so it does not need withSchool().
import { sql } from "drizzle-orm";
import { getDb } from "./client";

export type DbHealth =
  | { ok: true; latencyMs: number }
  | { ok: false; error: string };

export async function checkDatabase(timeoutMs = 5000): Promise<DbHealth> {
  const started = Date.now();
  try {
    const query = getDb().execute(sql`select 1`);
    const timeout = new Promise<never>((_, reject) =>
      setTimeout(() => reject(new Error(`No answer within ${timeoutMs} ms`)), timeoutMs),
    );
    await Promise.race([query, timeout]);
    return { ok: true, latencyMs: Date.now() - started };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : String(error) };
  }
}
