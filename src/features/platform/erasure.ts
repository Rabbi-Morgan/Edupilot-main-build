// S25 erasure of a school (Figma P06 "Erasure requests", P06.m). Four steps:
//   1 Written request: the Director's signed letter, uploaded by the Owner.
//   2 Final export: a full export made at once and kept until the end.
//   3 Hold period: 14 days in which either side can cancel. Nothing is deleted.
//   4 Erase and certify: the Owner types the school's name; every row of the school is deleted in
//     one transaction, then a certificate is issued. The audit keeps only the fact of erasure.
// Backups made after the erasure hold none of the school; older ones expire within 30 days, and
// the certificate says by when.
//
// CROSS-SCHOOL ACCESS: platform console. This is the one place a school is deleted, on the owner
// connection, after every check. Owner only.
import { and, count, desc, eq, sql } from "drizzle-orm";
import { getDb, type Db, type Tx } from "@/db/client";
import { platformAudit, platformErasures, platformExports, schools } from "@/db/schema";
import { parseDate } from "@/lib/dates";
import { formatDay } from "@/lib/format";
import { InputError } from "@/lib/input-error";
import { assertOwnerRole, type Owner } from "./accounts";
import { recordPlatformAudit } from "./audit";
import { addDays, BACKUP_KEEP_DAYS, certificateNumber, HOLD_DAYS, LETTER_MAX_BYTES, letterType, mayErase, sameName } from "./erasure-rules";
import { EXPORT_DAYS } from "./export-rules";

export type ErasureRequestInput = { schoolId: string; signedBy: string; signedOn: string; letterName: string; letter: Buffer };

// Step 1 (and 2: the final export is asked for in the same transaction).
export async function startErasure(owner: Owner, input: ErasureRequestInput, now = new Date(), db: Db = getDb()) {
  assertOwnerRole(owner);
  const signedBy = input.signedBy.trim();
  if (!signedBy) throw new InputError("Enter who signed the letter, e.g. Mrs A. Bello, Director.");
  const signedOn = parseDate(input.signedOn);
  if (!signedOn) throw new InputError("Enter the date on the letter as DD/MM/YYYY.");
  if (input.letter.length === 0) throw new InputError("Upload the signed letter.");
  if (input.letter.length > LETTER_MAX_BYTES) throw new InputError("The letter must be 2 MB or smaller. Scan it in black and white, or as a PDF.");
  const type = letterType(input.letter);
  if (!type) throw new InputError("Upload the letter as a PDF, JPG or PNG.");
  const today = now.toISOString().slice(0, 10);
  if (signedOn > today) throw new InputError("The letter's date cannot be in the future.");
  return db.transaction(async (tx) => {
    // CROSS-SCHOOL ACCESS: platform console (the school's name).
    const [school] = await tx.select({ id: schools.id, name: schools.name }).from(schools).where(eq(schools.id, input.schoolId));
    if (!school) throw new InputError("Choose a school.");
    const [open] = await tx.select({ id: platformErasures.id }).from(platformErasures).where(and(eq(platformErasures.schoolId, school.id), eq(platformErasures.status, "hold")));
    if (open) throw new InputError("This school already has an erasure request in progress.");
    const [finalExport] = await tx
      .insert(platformExports)
      .values({ schoolId: school.id, scope: "full", isFinal: true, requestedBy: owner.id, requestedByName: owner.fullName, requestedAt: now })
      .returning({ id: platformExports.id });
    const [made] = await tx
      .insert(platformErasures)
      .values({
        schoolId: school.id,
        schoolName: school.name,
        signedBy,
        signedOn,
        letter: input.letter,
        letterType: type,
        letterName: input.letterName.slice(0, 200) || "letter",
        recordedBy: owner.fullName,
        recordedAt: now,
        holdEndsOn: addDays(today, HOLD_DAYS),
        exportId: finalExport.id,
      })
      .returning();
    await recordPlatformAudit(tx, {
      owner,
      action: "erasure.requested",
      summary: `Recorded ${signedBy}'s written request to erase ${school.name}; hold ends ${formatDay(made.holdEndsOn)}`,
      school,
      newValue: { signedBy, signedOn, holdEndsOn: made.holdEndsOn },
    });
    return made;
  });
}

export async function listErasures(_owner: Owner, db: Db = getDb()) {
  return db
    .select({
      id: platformErasures.id,
      schoolId: platformErasures.schoolId,
      schoolName: platformErasures.schoolName,
      signedBy: platformErasures.signedBy,
      signedOn: platformErasures.signedOn,
      holdEndsOn: platformErasures.holdEndsOn,
      status: platformErasures.status,
      finalExportReadyAt: platformErasures.finalExportReadyAt,
      erasedAt: platformErasures.erasedAt,
      certificateNumber: platformErasures.certificateNumber,
    })
    .from(platformErasures)
    .orderBy(desc(platformErasures.recordedAt))
    .limit(100);
}

export async function getErasure(_owner: Owner, id: string, db: Db = getDb()) {
  const [row] = await db.select().from(platformErasures).where(eq(platformErasures.id, id));
  if (!row) return null;
  const { letter, ...rest } = row;
  return { ...rest, hasLetter: !!letter };
}

export async function getLetter(owner: Owner, id: string, db: Db = getDb()) {
  assertOwnerRole(owner);
  const [row] = await db.select({ letter: platformErasures.letter, type: platformErasures.letterType, name: platformErasures.letterName }).from(platformErasures).where(eq(platformErasures.id, id));
  if (!row?.letter) return null;
  return { bytes: row.letter, type: row.type ?? "application/octet-stream", name: row.name ?? "letter" };
}

// Either side may change its mind during the hold. The final export then expires like any other.
export async function cancelErasure(owner: Owner, id: string, reason: string, now = new Date(), db: Db = getDb()) {
  assertOwnerRole(owner);
  const why = reason.trim();
  if (!why) throw new InputError("Say why the request is cancelled.");
  await db.transaction(async (tx) => {
    const [row] = await tx.select().from(platformErasures).where(eq(platformErasures.id, id));
    if (!row) throw new InputError("That request no longer exists.");
    if (row.status !== "hold") throw new InputError("Only a request in progress can be cancelled.");
    await tx.update(platformErasures).set({ status: "cancelled", cancelledAt: now, cancelledBy: owner.fullName, cancelReason: why }).where(eq(platformErasures.id, id));
    if (row.exportId) {
      await tx.update(platformExports).set({ isFinal: false, expiresAt: new Date(now.getTime() + EXPORT_DAYS * 86_400_000) }).where(eq(platformExports.id, row.exportId));
    }
    await recordPlatformAudit(tx, {
      owner,
      action: "erasure.cancelled",
      summary: `Cancelled the erasure of ${row.schoolName}: ${why}`,
      school: row.schoolId ? { id: row.schoolId, name: row.schoolName } : undefined,
    });
  });
}

// Every table with a school_id column, from the catalogue (so the names are safe to quote).
async function schoolTables(tx: Tx): Promise<string[]> {
  const rows = (await tx.execute(sql`
    select distinct table_name::text as table_name from information_schema.columns
    where table_schema = 'public' and column_name = 'school_id'
      and table_name in (select table_name from information_schema.tables where table_schema = 'public' and table_type = 'BASE TABLE')
    order by table_name`)) as unknown as { table_name: string }[];
  return rows.map((r) => r.table_name);
}

// How many rows of the school are left in the whole database (0 after an erasure).
export async function rowsOfSchool(schoolId: string, db: Db | Tx = getDb()): Promise<Record<string, number>> {
  const left: Record<string, number> = {};
  for (const table of await schoolTables(db as Tx)) {
    const [{ n }] = (await db.execute(sql`select count(*)::int as n from ${sql.raw(`"${table}"`)} where "school_id" = ${schoolId}`)) as unknown as { n: number }[];
    if (n > 0) left[table] = n;
  }
  return left;
}

// Step 4. Owner only, after the hold, with the final export ready, and the school's name typed.
export async function eraseSchool(owner: Owner, id: string, typedName: string, now = new Date(), db: Db = getDb()) {
  assertOwnerRole(owner);
  const today = now.toISOString().slice(0, 10);
  return db.transaction(async (tx) => {
    const [row] = await tx.select().from(platformErasures).where(eq(platformErasures.id, id)).for("update");
    if (!row || !row.schoolId) throw new InputError("That request no longer exists.");
    if (row.status !== "hold") throw new InputError("Only a request in progress can be erased.");
    if (!row.finalExportReadyAt) throw new InputError("The final export is not ready yet.");
    if (!mayErase(row, today)) throw new InputError(`The hold period ends on ${formatDay(row.holdEndsOn)}. Nothing can be erased before then.`);
    if (!sameName(typedName, row.schoolName)) throw new InputError(`Type the school's name exactly: ${row.schoolName}.`);
    const schoolId = row.schoolId;

    const counts = await rowsOfSchool(schoolId, tx);
    delete counts.platform_erasures; // this request: kept, without the school
    const rowsDeleted = Object.values(counts).reduce((a, b) => a + b, 0) + 1; // + the school itself

    // The platform audit is read-only; an erasure is its one exception (drizzle/0055_s25_rls.sql).
    await tx.execute(sql`set local edupilot.audit_erasure = 'on'`);
    await tx.delete(platformAudit).where(eq(platformAudit.schoolId, schoolId));
    await tx.execute(sql`set local edupilot.audit_erasure = 'off'`);
    // These hold "restrict" links to other school tables, so they go first; everything else
    // follows the school by "on delete cascade".
    for (const table of ["transport_assignments", "route_stops", "invoices"]) {
      await tx.execute(sql`delete from ${sql.raw(`"${table}"`)} where "school_id" = ${schoolId}`);
    }
    await tx.delete(schools).where(eq(schools.id, schoolId));

    const left = await rowsOfSchool(schoolId, tx);
    delete left.platform_erasures;
    if (Object.keys(left).length > 0) throw new Error(`Erasure left rows behind: ${JSON.stringify(left)}`);

    const year = now.getUTCFullYear();
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext('erasure-certificate'))`);
    const [{ n }] = await tx.select({ n: count() }).from(platformErasures).where(sql`${platformErasures.certificateNumber} like ${`ERA-${year}-%`}`);
    const certificate = certificateNumber(year, Number(n) + 1);
    const backupsClearOn = addDays(today, BACKUP_KEEP_DAYS);
    await tx
      .update(platformErasures)
      .set({ status: "erased", schoolId: null, letter: null, letterType: null, erasedAt: now, erasedBy: owner.fullName, certificateNumber: certificate, backupsClearOn, rowsDeleted })
      .where(eq(platformErasures.id, id));
    // The fact of the erasure, and nothing of the school's data.
    await recordPlatformAudit(tx, {
      owner,
      action: "erasure.completed",
      summary: `Erased ${row.schoolName}: ${rowsDeleted.toLocaleString("en-NG")} rows deleted, certificate ${certificate}`,
      newValue: { schoolName: row.schoolName, certificate, requestedBy: row.signedBy, backupsClearOn },
    });
    return { certificate, rowsDeleted, backupsClearOn };
  });
}

