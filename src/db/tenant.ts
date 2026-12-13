// The single door to tenant data. Every query on a table with a school_id runs
// inside withSchool(), which:
//   1. opens a transaction,
//   2. stores the school id in the "app.school_id" setting for this transaction only,
//   3. switches to the restricted "edupilot_app" role so row-level security applies.
// Even if a query inside forgets `where school_id = ...`, Postgres still hides
// other schools' rows. See drizzle/0001_tenant_rls.sql and docs/ARCHITECTURE.md.
import { sql } from "drizzle-orm";
import { getDb, type Db, type DbOrTx, type Tx } from "./client";

export type TenantTx = Tx;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function withSchool<T>(
  schoolId: string,
  work: (tx: TenantTx) => Promise<T>,
  // Tests pass their own database; app code leaves this out. The Platform Console passes its
  // own transaction when it adds a school, so the school and its first Administrator are saved
  // together. That runs as a savepoint, and the role and school id then last until the outer
  // transaction ends, so the caller does its owner-only writes first.
  db: DbOrTx = getDb(),
): Promise<T> {
  if (!UUID.test(schoolId ?? "")) {
    throw new Error(`withSchool needs a valid school id, got "${schoolId}".`);
  }

  return (db as Db).transaction(async (tx) => {
    // `true` = local to this transaction, so the id can never leak to the next
    // request that reuses this pooled connection.
    await tx.execute(sql`select set_config('app.school_id', ${schoolId}, true)`);
    await tx.execute(sql`set local role edupilot_app`);
    return work(tx);
  });
}
