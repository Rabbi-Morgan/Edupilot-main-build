// Past results import (S17, Figma A18.3–A18.6): upload → check rows (nothing saved) → import,
// one batch that can be undone as a unit. Imported results are read only, on the pupil's
// record. They never touch live results, report cards or promotion (src/db/schema/history.ts).
import { and, desc, eq, inArray } from "drizzle-orm";
import { getDb, type Db } from "@/db/client";
import { historyResults, importBatches, pupils, users } from "@/db/schema";
import { withSchool, type TenantTx } from "@/db/tenant";
import { auditAs } from "@/features/audit/record";
import { assertCan, type Actor } from "@/features/permissions/actor";
import { parseCsv, toCsv } from "@/lib/csv";
import { InputError } from "@/lib/input-error";
import { historyKey, MAX_HISTORY_BYTES, MAX_HISTORY_ROWS, readHistoryRow, REQUIRED_COLUMNS, type HistoryColumn, type HistoryRow } from "./rules";

export type HistoryProblem = { row: number; pupil: string; problem: string };

type Checked = { total: number; ready: HistoryRow[]; problems: HistoryProblem[]; duplicates: HistoryProblem[]; errorReport: string };

async function checkRows(tx: TenantTx, text: string): Promise<Checked> {
  if (text.length > MAX_HISTORY_BYTES) throw new InputError("The file is larger than 2 MB. Split it, for example one session per file.");
  const table = parseCsv(text);
  if (table.length === 0) throw new InputError("The file is empty.");
  const header = table[0].map((h) => h.trim().toLowerCase().replace(/\s+/g, "_"));
  const missing = REQUIRED_COLUMNS.filter((c) => !header.includes(c));
  if (missing.length) throw new InputError(`The file is missing these columns: ${missing.join(", ")}. Start from the template.`);
  const body = table.slice(1).filter((cells) => cells.some((c) => c.trim() !== ""));
  if (body.length > MAX_HISTORY_ROWS) throw new InputError(`Up to ${MAX_HISTORY_ROWS.toLocaleString("en-GB")} rows at a time. Split the file, for example one session per file.`);

  const known = await tx.select({ id: pupils.id, admissionNumber: pupils.admissionNumber, firstName: pupils.firstName, lastName: pupils.lastName }).from(pupils);
  const byNumber = new Map(known.map((p) => [p.admissionNumber.trim().toLowerCase(), p]));
  // Results already imported (in batches not undone) are duplicates, never overwritten.
  const saved = await tx
    .select({ pupilId: historyResults.pupilId, sessionName: historyResults.sessionName, term: historyResults.term, subject: historyResults.subject })
    .from(historyResults)
    .innerJoin(importBatches, eq(importBatches.id, historyResults.batchId))
    .where(eq(importBatches.status, "committed"));
  const seen = new Set(saved.map((r) => historyKey({ ...r, term: r.term as 1 | 2 | 3 })));

  const ready: HistoryRow[] = [];
  const problems: HistoryProblem[] = [];
  const duplicates: HistoryProblem[] = [];
  const badLines: string[][] = [];
  body.forEach((cells, index) => {
    const row = index + 2;
    const get = (c: HistoryColumn) => {
      const i = header.indexOf(c);
      return i === -1 ? "" : (cells[i] ?? "").trim();
    };
    const pupilRecord = byNumber.get(get("admission_number").toLowerCase());
    const pupil = pupilRecord ? `${pupilRecord.firstName} ${pupilRecord.lastName}` : get("pupil_name") || get("admission_number") || "(no pupil)";
    const result = readHistoryRow(get, (n) => byNumber.get(n.trim().toLowerCase())?.id);
    if (typeof result === "string") {
      problems.push({ row, pupil, problem: result });
      badLines.push([String(row), ...cells, result]);
      return;
    }
    const key = historyKey(result);
    if (seen.has(key)) {
      duplicates.push({ row, pupil, problem: `Already imported: ${result.subject}, ${result.sessionName} term ${result.term}` });
      return;
    }
    seen.add(key);
    ready.push(result);
  });
  const errorReport = badLines.length ? toCsv([["row", ...table[0], "problem"], ...badLines]) : "";
  return { total: body.length, ready, problems, duplicates, errorReport };
}

// Step 2, "Check rows" (the brief's dry run): nothing is saved.
export async function checkHistoryImport(actor: Actor, text: string, db: Db = getDb()) {
  assertCan(actor, "data.import");
  const c = await withSchool(actor.schoolId, (tx) => checkRows(tx, text), db);
  const sessions = [...new Set(c.ready.map((r) => r.sessionName))].sort();
  return { total: c.total, readyCount: c.ready.length, sessions, problems: c.problems.slice(0, 200), problemCount: c.problems.length, duplicates: c.duplicates.slice(0, 200), duplicateCount: c.duplicates.length, errorReport: c.errorReport };
}

// Step 3: checks again (data may have changed), then saves every ready row as one batch.
export async function runHistoryImport(actor: Actor, text: string, fileName: string, db: Db = getDb()) {
  assertCan(actor, "data.import");
  return withSchool(
    actor.schoolId,
    async (tx) => {
      const c = await checkRows(tx, text);
      if (c.ready.length === 0) throw new InputError("No rows are ready to import. Fix the problems and upload again.");
      const name = fileName.trim().slice(0, 200) || "history.csv";
      const [batch] = await tx
        .insert(importBatches)
        .values({ schoolId: actor.schoolId, kind: "history", fileName: name, fileText: text, accepted: c.ready.length, rejected: c.problems.length, runBy: actor.userId })
        .returning({ id: importBatches.id });
      for (let i = 0; i < c.ready.length; i += 1000) {
        await tx.insert(historyResults).values(c.ready.slice(i, i + 1000).map((r) => ({ ...r, schoolId: actor.schoolId, batchId: batch.id })));
      }
      await auditAs(tx, actor, {
        action: "history.imported",
        summary: `Imported ${c.ready.length} past results from ${name}`,
        recordType: "import_batch",
        recordId: batch.id,
        recordLabel: name,
        newValue: { accepted: c.ready.length, rejected: c.problems.length, duplicates: c.duplicates.length },
      });
      return { batchId: batch.id, imported: c.ready.length, problemCount: c.problems.length, duplicateCount: c.duplicates.length, errorReport: c.errorReport };
    },
    db,
  );
}

// Undo (Figma A18.6 "Undone"): removes every result of the batch; the record stays.
export async function undoHistoryImport(actor: Actor, batchId: string, db: Db = getDb()) {
  assertCan(actor, "data.import");
  await withSchool(
    actor.schoolId,
    async (tx) => {
      const [batch] = await tx.select().from(importBatches).where(eq(importBatches.id, batchId));
      if (!batch) throw new InputError("Import not found.");
      if (batch.status === "undone") throw new InputError("This import was already undone.");
      await tx.delete(historyResults).where(eq(historyResults.batchId, batch.id));
      await tx.update(importBatches).set({ status: "undone", undoneBy: actor.userId, undoneAt: new Date() }).where(eq(importBatches.id, batch.id));
      await auditAs(tx, actor, {
        action: "history.import_undone",
        summary: `Undid the import of ${batch.fileName} (${batch.accepted} past results removed)`,
        recordType: "import_batch",
        recordId: batch.id,
        recordLabel: batch.fileName,
        oldValue: { status: "committed", accepted: batch.accepted },
        newValue: { status: "undone" },
      });
    },
    db,
  );
}

// Import history list (Figma A18.6).
export async function listImports(actor: Actor, db: Db = getDb()) {
  assertCan(actor, "data.import");
  return withSchool(
    actor.schoolId,
    (tx) =>
      tx
        .select({
          id: importBatches.id,
          fileName: importBatches.fileName,
          kind: importBatches.kind,
          accepted: importBatches.accepted,
          rejected: importBatches.rejected,
          status: importBatches.status,
          runAt: importBatches.runAt,
          runBy: users.fullName,
          undoneAt: importBatches.undoneAt,
        })
        .from(importBatches)
        .leftJoin(users, eq(users.id, importBatches.runBy))
        .orderBy(desc(importBatches.runAt)),
    db,
  );
}

// The original file, kept with the record (brief section 18).
export async function importFile(actor: Actor, batchId: string, db: Db = getDb()) {
  assertCan(actor, "data.import");
  const [row] = await withSchool(actor.schoolId, (tx) => tx.select({ fileName: importBatches.fileName, fileText: importBatches.fileText }).from(importBatches).where(eq(importBatches.id, batchId)), db);
  return row ?? null;
}

export type PastTerm = { sessionName: string; term: number; className: string; average: number | null; rows: { subject: string; score: number | null; grade: string; comment: string }[] };

// A pupil's past results, newest session first. Shown to whoever may see the pupil's record
// (the page checks); the caller passes a pupil id they are allowed to view.
export async function pupilHistory(tx: TenantTx, pupilId: string): Promise<PastTerm[]> {
  const rows = await tx
    .select({ sessionName: historyResults.sessionName, term: historyResults.term, className: historyResults.className, subject: historyResults.subject, score: historyResults.score, grade: historyResults.grade, comment: historyResults.comment })
    .from(historyResults)
    .innerJoin(importBatches, and(eq(importBatches.id, historyResults.batchId), eq(importBatches.status, "committed")))
    .where(inArray(historyResults.pupilId, [pupilId]))
    .orderBy(desc(historyResults.sessionName), desc(historyResults.term), historyResults.subject);
  const terms = new Map<string, PastTerm>();
  for (const r of rows) {
    const key = `${r.sessionName}|${r.term}`;
    if (!terms.has(key)) terms.set(key, { sessionName: r.sessionName, term: r.term, className: r.className, average: null, rows: [] });
    terms.get(key)!.rows.push({ subject: r.subject, score: r.score, grade: r.grade, comment: r.comment });
  }
  for (const t of terms.values()) {
    const scores = t.rows.map((r) => r.score).filter((s): s is number => s !== null);
    t.average = scores.length ? Math.round((scores.reduce((a, b) => a + b, 0) / scores.length) * 10) / 10 : null;
  }
  return [...terms.values()];
}


// For the pupil record page: same permission as the record itself.
export async function getPupilHistory(actor: Actor, pupilId: string, db: Db = getDb()) {
  assertCan(actor, "pupils.view");
  return withSchool(actor.schoolId, (tx) => pupilHistory(tx, pupilId), db);
}
