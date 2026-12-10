// Mock codes (Figma Q10 Codes and batches, Q06 Redeem a code), S16.
// The practice team makes a batch of one-use codes for an exam, for a school or a Practice
// pack, and downloads them once as a sheet (owner's choice: handed out, no payment). A pupil
// redeems a code once; it unlocks that exam's mocks until the batch's date. A code already
// used is refused (plan acceptance: "reused code is rejected").
//
// CENTRAL PRACTICE DATA: owner connection, no withSchool (src/db/schema/practice.ts).
import { and, count, desc, eq, gte, isNotNull, isNull } from "drizzle-orm";
import { getDb, type Db } from "@/db/client";
import { practiceCodeBatches, practiceCodes, practiceFormats, schools } from "@/db/schema";
import { sha256 } from "@/features/auth/crypto";
import { parseDate } from "@/lib/dates";
import { InputError } from "@/lib/input-error";
import type { PracticeUser } from "./accounts";
import { lagosDay, makeCode, MAX_BATCH, normaliseCode } from "./mock-rules";
import { assertEditor } from "./rules";

export type BatchInput = { name: string; formatId: string; schoolId: string; label: string; count: string; validUntil: string };

// Returns the codes in plain text. They are not kept: this is the only time they exist.
export async function createBatch(user: PracticeUser, input: BatchInput, now = new Date(), db: Db = getDb()): Promise<{ name: string; codes: string[] }> {
  assertEditor(user);
  const name = input.name.trim().toUpperCase();
  const howMany = Number(input.count);
  const validUntil = parseDate(input.validUntil);
  if (!name) throw new InputError("Enter a batch name, e.g. WIS-2026-T2.");
  if (!Number.isInteger(howMany) || howMany < 1 || howMany > MAX_BATCH) throw new InputError(`A batch has 1 to ${MAX_BATCH} codes.`);
  if (!validUntil) throw new InputError("Enter the last day the codes work.");
  if (validUntil < lagosDay(now)) throw new InputError("The last day is already past.");
  const [format] = await db.select({ id: practiceFormats.id }).from(practiceFormats).where(eq(practiceFormats.id, input.formatId)).limit(1);
  if (!format) throw new InputError("Choose the exam the codes unlock.");
  let schoolId: string | null = null;
  if (input.schoolId) {
    // CROSS-SCHOOL ACCESS: only checks the school exists (the practice team lists every school).
    const [school] = await db.select({ id: schools.id }).from(schools).where(eq(schools.id, input.schoolId)).limit(1);
    if (!school) throw new InputError("That school no longer exists.");
    schoolId = school.id;
  }
  const label = input.label.trim();
  if (!schoolId && !label) throw new InputError("Choose a school, or name the Practice pack (e.g. Practice pack, BECE).");
  const [taken] = await db.select({ id: practiceCodeBatches.id }).from(practiceCodeBatches).where(eq(practiceCodeBatches.name, name)).limit(1);
  if (taken) throw new InputError("A batch with this name already exists.");

  const codes = new Set<string>();
  while (codes.size < howMany) codes.add(makeCode());
  const list = [...codes];
  await db.transaction(async (tx) => {
    const [batch] = await tx
      .insert(practiceCodeBatches)
      .values({ name, formatId: format.id, schoolId, label: schoolId ? "" : label, validUntil, createdBy: user.id })
      .returning({ id: practiceCodeBatches.id });
    for (let i = 0; i < list.length; i += 500) {
      await tx.insert(practiceCodes).values(list.slice(i, i + 500).map((code) => ({ batchId: batch.id, codeHash: sha256(code) })));
    }
  });
  return { name, codes: list };
}

export type BatchRow = {
  id: string;
  name: string;
  forName: string;
  examName: string;
  codes: number;
  redeemed: number;
  validUntil: string;
  status: "active" | "expired" | "revoked";
};

export type CodeStats = { issued: number; redeemed: number; unused: number; expiringSoon: number };

export async function listBatches(user: PracticeUser, now = new Date(), db: Db = getDb()): Promise<{ batches: BatchRow[]; stats: CodeStats }> {
  assertEditor(user);
  const today = lagosDay(now);
  const in30 = lagosDay(new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000));
  const rows = await db
    .select({
      id: practiceCodeBatches.id,
      name: practiceCodeBatches.name,
      label: practiceCodeBatches.label,
      schoolName: schools.name,
      examName: practiceFormats.name,
      validUntil: practiceCodeBatches.validUntil,
      revokedAt: practiceCodeBatches.revokedAt,
    })
    .from(practiceCodeBatches)
    .innerJoin(practiceFormats, eq(practiceFormats.id, practiceCodeBatches.formatId))
    .leftJoin(schools, eq(schools.id, practiceCodeBatches.schoolId))
    .orderBy(desc(practiceCodeBatches.createdAt));
  const issued = await db.select({ batchId: practiceCodes.batchId, n: count() }).from(practiceCodes).groupBy(practiceCodes.batchId);
  const used = await db.select({ batchId: practiceCodes.batchId, n: count() }).from(practiceCodes).where(isNotNull(practiceCodes.redeemedBy)).groupBy(practiceCodes.batchId);
  const batches = rows.map((b) => ({
    id: b.id,
    name: b.name,
    forName: b.schoolName ?? b.label,
    examName: b.examName,
    codes: issued.find((x) => x.batchId === b.id)?.n ?? 0,
    redeemed: used.find((x) => x.batchId === b.id)?.n ?? 0,
    validUntil: b.validUntil,
    status: b.revokedAt ? ("revoked" as const) : b.validUntil < today ? ("expired" as const) : ("active" as const),
  }));
  const active = batches.filter((b) => b.status === "active");
  return {
    batches,
    stats: {
      issued: batches.reduce((s, b) => s + b.codes, 0),
      redeemed: batches.reduce((s, b) => s + b.redeemed, 0),
      unused: active.reduce((s, b) => s + b.codes - b.redeemed, 0),
      expiringSoon: active.filter((b) => b.validUntil <= in30).reduce((s, b) => s + b.codes - b.redeemed, 0),
    },
  };
}

// Revoked codes stop working, and so do the unlocks they already gave.
export async function revokeBatch(user: PracticeUser, id: string, now = new Date(), db: Db = getDb()): Promise<void> {
  assertEditor(user);
  await db.update(practiceCodeBatches).set({ revokedAt: now }).where(and(eq(practiceCodeBatches.id, id), isNull(practiceCodeBatches.revokedAt)));
}

export type Redeemed = { examName: string; validUntil: string; schoolName: string | null };

export async function redeemCode(user: PracticeUser, typed: string, now = new Date(), db: Db = getDb()): Promise<Redeemed> {
  if (user.role !== "learner") throw new InputError("Codes are for pupils' accounts.");
  const code = normaliseCode(typed);
  if (!code) throw new InputError("Codes look like EDU-7K2M-9QX4: 8 letters and numbers after EDU.");
  const [row] = await db
    .select({
      id: practiceCodes.id,
      redeemedBy: practiceCodes.redeemedBy,
      formatId: practiceCodeBatches.formatId,
      examName: practiceFormats.name,
      validUntil: practiceCodeBatches.validUntil,
      revokedAt: practiceCodeBatches.revokedAt,
      schoolName: schools.name,
    })
    .from(practiceCodes)
    .innerJoin(practiceCodeBatches, eq(practiceCodeBatches.id, practiceCodes.batchId))
    .innerJoin(practiceFormats, eq(practiceFormats.id, practiceCodeBatches.formatId))
    .leftJoin(schools, eq(schools.id, practiceCodeBatches.schoolId))
    .where(eq(practiceCodes.codeHash, sha256(code)))
    .limit(1);
  if (!row) throw new InputError("That code was not found. Check the letters and numbers, and try again.");
  if (row.redeemedBy === user.id) throw new InputError("You already used this code.");
  if (row.redeemedBy) throw new InputError("This code was already used. Ask your teacher or the Practice team for a new code.");
  if (row.revokedAt) throw new InputError("This code was withdrawn. Ask your teacher or the Practice team for a new code.");
  if (row.validUntil < lagosDay(now)) throw new InputError("This code has expired. Ask your teacher or the Practice team for a new code.");

  // Only claims the code if nobody claimed it in the meantime (two people typing it at once).
  const claimed = await db
    .update(practiceCodes)
    .set({ redeemedBy: user.id, redeemedAt: now })
    .where(and(eq(practiceCodes.id, row.id), isNull(practiceCodes.redeemedBy)))
    .returning({ id: practiceCodes.id });
  if (claimed.length === 0) throw new InputError("This code was already used. Ask your teacher or the Practice team for a new code.");
  return { examName: row.examName, validUntil: row.validUntil, schoolName: row.schoolName };
}

// The exams this account has unlocked: format id → last day ("YYYY-MM-DD"), latest wins.
export async function unlockedFormats(db: Db, accountId: string, now = new Date()): Promise<Map<string, string>> {
  const rows = await db
    .select({ formatId: practiceCodeBatches.formatId, validUntil: practiceCodeBatches.validUntil })
    .from(practiceCodes)
    .innerJoin(practiceCodeBatches, eq(practiceCodeBatches.id, practiceCodes.batchId))
    .where(and(eq(practiceCodes.redeemedBy, accountId), isNull(practiceCodeBatches.revokedAt), gte(practiceCodeBatches.validUntil, lagosDay(now))));
  const map = new Map<string, string>();
  for (const r of rows) if (!map.has(r.formatId) || map.get(r.formatId)! < r.validUntil) map.set(r.formatId, r.validUntil);
  return map;
}
