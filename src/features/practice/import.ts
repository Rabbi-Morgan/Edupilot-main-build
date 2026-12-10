// Question import from a CSV file (Figma Q09: Upload → Check rows → Import).
// Every row is checked first and nothing is saved until "Import". A bad row is reported
// with its spreadsheet row number and skipped, never silently dropped. Imported questions
// start "In review": nothing reaches pupils until an editor makes it live.
// Only CSV: Excel can "Save as CSV UTF-8" (owner's choice, S15).
//
// CENTRAL PRACTICE DATA: owner connection, no withSchool (src/db/schema/practice.ts).
import { getDb, type Db, type DbOrTx } from "@/db/client";
import { practiceFormats, practiceImports, practicePassages, practiceQuestions } from "@/db/schema";
import { parseCsv, toCsv } from "@/lib/csv";
import { InputError } from "@/lib/input-error";
import type { PracticeUser } from "./accounts";
import { mathProblem } from "./math";
import { assertEditor, checkQuestion, stemKey, type CleanQuestion } from "./rules";

export const MAX_IMPORT_ROWS = 2000;

export const IMPORT_COLUMNS = [
  "exam",
  "subject",
  "topic",
  "level",
  "type",
  "question",
  "option_a",
  "option_b",
  "option_c",
  "option_d",
  "option_e",
  "answer",
  "explanation",
  "passage_title",
  "passage_text",
] as const;
type Column = (typeof IMPORT_COLUMNS)[number];

export function importTemplateCsv(): string {
  return toCsv([
    [...IMPORT_COLUMNS],
    ["BECE", "Mathematics", "Fractions", "easy", "single", "Which fraction is equal to $\\frac{3}{4}$?", "$\\frac{3}{8}$", "$\\frac{4}{6}$", "$\\frac{6}{8}$", "$\\frac{6}{12}$", "", "C", "Multiply the top and the bottom of 3/4 by 2.", "", ""],
    ["BECE", "Basic Science", "Plants", "easy", "multiple", "Which of these do plants need to make food?", "Sunlight", "Sand", "Water", "Salt", "", "A,C", "Plants use sunlight, water and carbon dioxide.", "", ""],
    ["BECE", "Social Studies", "Nigeria", "easy", "true_false", "Abuja is the capital of Nigeria.", "", "", "", "", "", "True", "", "", ""],
    ["BECE", "Social Studies", "Nigeria", "medium", "fill_in", "The capital of Nigeria is ____.", "", "", "", "", "", "Abuja", "", "", ""],
    ["BECE", "English Language", "Comprehension", "medium", "single", "What did Ada carry to the market?", "Yams", "Rice", "Oranges", "Fish", "", "C", "", "Market day", "Ada walked to the market with a basket of oranges…"],
  ]);
}

export type RowResult =
  | { row: number; status: "valid"; stem: string; subject: string; answer: string }
  | { row: number; status: "duplicate"; stem: string; subject: string; answer: string; duplicateOf: number }
  | { row: number; status: "error"; stem: string; subject: string; answer: string; problem: string };

export type ReadyQuestion = CleanQuestion & {
  row: number;
  formatId: string;
  duplicateOf: number | null;
  passage: { title: string; body: string } | null;
};

export type ImportCheck = { total: number; rows: RowResult[]; ready: ReadyQuestion[]; valid: number; duplicates: number; errors: number; errorReport: string };

type Known = {
  formats: { id: string; name: string }[];
  // stemKey → question number already in the bank
  stems: Map<string, number>;
  // passage titles already in the bank (lower case)
  passages: Set<string>;
};

// Checks every row against the rules and what is already in the bank. No database: the
// caller passes what it knows, so tests can run it directly.
export function checkRows(text: string, known: Known): ImportCheck {
  const table = parseCsv(text.replace(/^﻿/, ""));
  if (table.length < 2) throw new InputError("The file has no rows under the header. Use the template.");
  const header = table[0].map((h) => h.trim().toLowerCase());
  const missing = IMPORT_COLUMNS.filter((c) => !header.includes(c) && !["option_e", "explanation", "passage_title", "passage_text"].includes(c));
  if (missing.length) throw new InputError(`The header is missing: ${missing.join(", ")}. Use the template.`);
  const body = table.slice(1).filter((r) => r.some((cell) => cell.trim() !== ""));
  if (body.length > MAX_IMPORT_ROWS) throw new InputError(`At most ${MAX_IMPORT_ROWS.toLocaleString("en-NG")} rows at a time. Split the file.`);

  const formatByName = new Map(known.formats.map((f) => [f.name.trim().toLowerCase(), f.id]));
  const seenStems = new Map<string, number>(); // stemKey → row number earlier in this file
  const filePassages = new Set<string>();
  const rows: RowResult[] = [];
  const ready: ReadyQuestion[] = [];
  const badLines: string[][] = [];

  table.slice(1).forEach((line, index) => {
    if (!line.some((cell) => cell.trim() !== "")) return;
    const row = index + 2; // spreadsheet row: the header is row 1
    const get = (c: Column) => (header.includes(c) ? (line[header.indexOf(c)] ?? "").trim() : "");
    const shown = { row, stem: get("question"), subject: get("subject"), answer: get("answer") };
    const bad = (problem: string) => {
      rows.push({ ...shown, status: "error", problem });
      badLines.push([String(row), ...line, problem]);
    };

    const formatId = formatByName.get(get("exam").toLowerCase());
    if (!get("exam")) return bad("exam missing");
    if (!formatId) return bad(`exam "${get("exam")}" is not on the Exam formats page`);

    const checked = checkQuestion({
      subject: get("subject"),
      topic: get("topic"),
      level: get("level"),
      type: get("type"),
      stem: get("question"),
      options: [get("option_a"), get("option_b"), get("option_c"), get("option_d"), get("option_e")],
      answer: get("answer"),
      explanation: get("explanation"),
    });
    if (!checked.ok) return bad(checked.problem);

    // A passage is written once; later rows with the same title share it.
    const title = get("passage_title");
    const passageText = get("passage_text");
    let passage: ReadyQuestion["passage"] = null;
    if (title) {
      const key = title.toLowerCase();
      if (!passageText && !known.passages.has(key) && !filePassages.has(key)) return bad(`passage "${title}" has no passage_text`);
      const problem = passageText ? mathProblem(passageText) : null;
      if (problem) return bad(`passage: ${problem}`);
      filePassages.add(key);
      passage = { title, body: passageText };
    }

    const key = stemKey(checked.question.stem);
    const earlierRow = seenStems.get(key);
    if (earlierRow) return bad(`same question as row ${earlierRow}`);
    seenStems.set(key, row);

    const duplicateOf = known.stems.get(key) ?? null;
    rows.push(duplicateOf ? { ...shown, status: "duplicate", duplicateOf } : { ...shown, status: "valid" });
    ready.push({ ...checked.question, row, formatId, duplicateOf, passage });
  });

  const errors = rows.filter((r) => r.status === "error").length;
  const duplicates = rows.filter((r) => r.status === "duplicate").length;
  const errorReport = badLines.length ? toCsv([["row", ...table[0], "problem"], ...badLines]) : "";
  return { total: rows.length, rows, ready, valid: ready.length - duplicates, duplicates, errors, errorReport };
}

async function knownFromBank(db: DbOrTx): Promise<Known> {
  const [formats, questions, passages] = await Promise.all([
    db.select({ id: practiceFormats.id, name: practiceFormats.name }).from(practiceFormats),
    db.select({ stem: practiceQuestions.stem, number: practiceQuestions.number }).from(practiceQuestions),
    db.select({ title: practicePassages.title }).from(practicePassages),
  ]);
  return {
    formats,
    stems: new Map(questions.map((q) => [stemKey(q.stem), q.number])),
    passages: new Set(passages.map((p) => p.title.toLowerCase())),
  };
}

// Step 2, "Check rows": nothing is saved.
export async function checkImport(user: PracticeUser, text: string, db: Db = getDb()): Promise<ImportCheck> {
  assertEditor(user);
  return checkRows(text, await knownFromBank(db));
}

export type ImportResult = { number: number; imported: number; duplicates: number; errors: number; errorReport: string };

// Step 3, "Import": checks again (the bank may have changed), then saves every ready row in
// one transaction, recorded as a numbered batch with the editor's name (Figma Q09 footer).
export async function runImport(user: PracticeUser, text: string, fileName: string, db: Db = getDb()): Promise<ImportResult> {
  assertEditor(user);
  return db.transaction(async (tx) => {
    const check = checkRows(text, await knownFromBank(tx));
    if (check.ready.length === 0) throw new InputError("No rows are ready to import. Fix the problems and upload again.");

    // Passages: reuse one with the same title, else create it once.
    const existing = await tx.select({ id: practicePassages.id, title: practicePassages.title }).from(practicePassages);
    const passageId = new Map(existing.map((p) => [p.title.toLowerCase(), p.id]));
    for (const q of check.ready) {
      if (!q.passage || passageId.has(q.passage.title.toLowerCase())) continue;
      const [made] = await tx.insert(practicePassages).values({ title: q.passage.title, body: q.passage.body }).returning({ id: practicePassages.id });
      passageId.set(q.passage.title.toLowerCase(), made.id);
    }

    const [batch] = await tx
      .insert(practiceImports)
      .values({ fileName: fileName || "questions.csv", rowsRead: check.total, imported: check.ready.length, errors: check.errors, createdBy: user.id })
      .returning({ id: practiceImports.id, number: practiceImports.number });

    // In chunks, so a 2,000-row file stays well under Postgres's parameter limit.
    const values = check.ready.map((q) => ({
      formatId: q.formatId,
      subject: q.subject,
      topic: q.topic,
      level: q.level,
      type: q.type,
      stem: q.stem,
      options: q.options,
      correct: q.correct,
      accepted: q.accepted,
      explanation: q.explanation,
      passageId: q.passage ? passageId.get(q.passage.title.toLowerCase()) ?? null : null,
      status: "in_review" as const,
      duplicateOf: q.duplicateOf,
      importId: batch.id,
      createdBy: user.id,
    }));
    for (let i = 0; i < values.length; i += 200) await tx.insert(practiceQuestions).values(values.slice(i, i + 200));

    return { number: batch.number, imported: check.ready.length, duplicates: check.duplicates, errors: check.errors, errorReport: check.errorReport };
  });
}
