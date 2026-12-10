// Reading one row of a past-results CSV (S17). Pure functions, tested without a database.
// The template has one row per pupil, term and subject, the shape most schools' Excel sheets
// can be turned into: admission_number, session, term, class, subject, score, grade, comment.
import { toCsv } from "@/lib/csv";

export const HISTORY_COLUMNS = ["admission_number", "pupil_name", "session", "term", "class", "subject", "score", "grade", "comment"] as const;
export const REQUIRED_COLUMNS = ["admission_number", "session", "term", "class", "subject"] as const;
export type HistoryColumn = (typeof HISTORY_COLUMNS)[number];

// About 4 sessions × 350 pupils × 3 terms × 12 subjects is 50,000 rows: import a session or
// a term per file. 2 MB keeps the upload under the server action limit (next.config.ts).
export const MAX_HISTORY_ROWS = 20_000;
export const MAX_HISTORY_BYTES = 2 * 1024 * 1024;

export function historyTemplateCsv(): string {
  return toCsv([
    [...HISTORY_COLUMNS],
    ["WIS/2019/0042", "Amina Okafor", "2022/23", "1", "Primary 3A", "Mathematics", "78", "B", ""],
    ["WIS/2019/0042", "Amina Okafor", "2022/23", "1", "Primary 3A", "English", "84", "A", "Reads with expression"],
  ]);
}

// "2022/23", "2022/2023" or "2022-2023" → "2022/23". The second year must follow the first.
export function readSession(value: string): string | null {
  const m = value.trim().match(/^(\d{4})\s*[/-]\s*(\d{2}|\d{4})$/);
  if (!m) return null;
  const first = Number(m[1]);
  const second = m[2].length === 2 ? Math.floor(first / 100) * 100 + Number(m[2]) : Number(m[2]);
  if (second !== first + 1 || first < 1990 || first > 2100) return null;
  return `${first}/${String(second).slice(2)}`;
}

// "1", "1st", "First", "First term", "Term 1" → 1.
export function readTerm(value: string): 1 | 2 | 3 | null {
  const v = value.trim().toLowerCase().replace(/\s*term\s*/g, "");
  const words: Record<string, 1 | 2 | 3> = { "1": 1, "1st": 1, first: 1, "2": 2, "2nd": 2, second: 2, "3": 3, "3rd": 3, third: 3 };
  return words[v] ?? null;
}

// Empty → null (a grade or comment only). Otherwise a number from 0 to 100, one decimal.
export function readScore(value: string): number | null | "bad" {
  const v = value.trim().replace(/%$/, "");
  if (v === "") return null;
  if (!/^\d{1,3}(\.\d+)?$/.test(v)) return "bad";
  const n = Math.round(Number(v) * 10) / 10;
  return n > 100 ? "bad" : n;
}

export type HistoryRow = {
  pupilId: string;
  sessionName: string;
  term: 1 | 2 | 3;
  className: string;
  subject: string;
  score: number | null;
  grade: string;
  comment: string;
};

// The same pupil, session, term and subject twice is one result, not two.
export function historyKey(r: Pick<HistoryRow, "pupilId" | "sessionName" | "term" | "subject">): string {
  return `${r.pupilId}|${r.sessionName}|${r.term}|${r.subject.toLowerCase()}`;
}

// Checks one row. `pupilIdOf` finds a pupil by admission number (any status: pupils who left
// still have history). Returns the row to save, or the problem to show.
export function readHistoryRow(get: (c: HistoryColumn) => string, pupilIdOf: (admissionNumber: string) => string | undefined): HistoryRow | string {
  const admissionNumber = get("admission_number");
  if (!admissionNumber) return "Admission number missing";
  const pupilId = pupilIdOf(admissionNumber);
  if (!pupilId) return `No pupil with admission number ${admissionNumber}. Import or add the pupil first`;
  const sessionName = readSession(get("session"));
  if (!sessionName) return `Session not understood: ${get("session") || "(empty)"} (write it like 2022/23)`;
  const term = readTerm(get("term"));
  if (!term) return `Term must be 1, 2 or 3: ${get("term") || "(empty)"}`;
  const className = get("class");
  if (!className) return "Class missing";
  const subject = get("subject");
  if (!subject) return "Subject missing";
  const score = readScore(get("score"));
  if (score === "bad") return `Score must be a number from 0 to 100: ${get("score")}`;
  const grade = get("grade").slice(0, 20);
  const comment = get("comment").slice(0, 500);
  if (score === null && !grade && !comment) return "Score, grade or comment needed";
  return { pupilId, sessionName, term, className: className.slice(0, 60), subject: subject.slice(0, 80), score, grade, comment };
}
