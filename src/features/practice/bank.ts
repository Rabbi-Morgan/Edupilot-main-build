// The central question bank for the practice team (Figma Q07). Every question is reviewed
// by an editor before it goes live to pupils: new and imported questions start "In review".
//
// CENTRAL PRACTICE DATA: owner connection, no withSchool (src/db/schema/practice.ts).
import { and, count, countDistinct, desc, eq, isNull, sql, type SQL } from "drizzle-orm";
import { getDb, type Db } from "@/db/client";
import { practiceFormats, practicePassages, practiceQuestions, practiceReports, type QuestionStatus } from "@/db/schema";
import { InputError } from "@/lib/input-error";
import type { PracticeUser } from "./accounts";
import { assertEditor, checkQuestion, STATUS_LABEL, type QuestionDraft } from "./rules";

export const BANK_PAGE = 100;
export const MAX_IMAGE_BYTES = 300 * 1024;
const IMAGE_TYPES = ["image/png", "image/jpeg"];

export type BankStats = { total: number; live: number; inReview: number; reported: number };

export async function bankStats(user: PracticeUser, db: Db = getDb()): Promise<BankStats> {
  assertEditor(user);
  const byStatus = await db.select({ status: practiceQuestions.status, n: count() }).from(practiceQuestions).groupBy(practiceQuestions.status);
  const [reported] = await db.select({ n: countDistinct(practiceReports.questionId) }).from(practiceReports).where(isNull(practiceReports.closedAt));
  const n = (s: QuestionStatus) => byStatus.find((r) => r.status === s)?.n ?? 0;
  return { total: byStatus.reduce((sum, r) => sum + r.n, 0), live: n("live"), inReview: n("in_review"), reported: reported?.n ?? 0 };
}

export type BankRow = {
  id: string;
  number: number;
  stem: string;
  subject: string;
  topic: string;
  level: string;
  format: string;
  status: QuestionStatus;
  reports: number;
  duplicateOf: number | null;
};

export type BankFilter = { subject?: string; status?: string; q?: string };

// Newest first, one page. Reported questions are listed whatever their status.
export async function listQuestions(user: PracticeUser, filter: BankFilter, db: Db = getDb()): Promise<{ rows: BankRow[]; subjects: string[] }> {
  assertEditor(user);
  const reports = db
    .select({ questionId: practiceReports.questionId, n: count().as("n") })
    .from(practiceReports)
    .where(isNull(practiceReports.closedAt))
    .groupBy(practiceReports.questionId)
    .as("open_reports");
  const where: SQL[] = [];
  if (filter.subject) where.push(eq(practiceQuestions.subject, filter.subject));
  if (filter.status === "reported") where.push(sql`${reports.n} > 0`);
  else if (filter.status && filter.status in STATUS_LABEL) where.push(eq(practiceQuestions.status, filter.status as QuestionStatus));
  if (filter.q) where.push(sql`${practiceQuestions.stem} ilike ${"%" + filter.q.replace(/[%_\\]/g, "\\$&") + "%"}`);

  const rows = await db
    .select({
      id: practiceQuestions.id,
      number: practiceQuestions.number,
      stem: practiceQuestions.stem,
      subject: practiceQuestions.subject,
      topic: practiceQuestions.topic,
      level: practiceQuestions.level,
      format: practiceFormats.name,
      status: practiceQuestions.status,
      reports: sql<number>`coalesce(${reports.n}, 0)::int`,
      duplicateOf: practiceQuestions.duplicateOf,
    })
    .from(practiceQuestions)
    .innerJoin(practiceFormats, eq(practiceFormats.id, practiceQuestions.formatId))
    .leftJoin(reports, eq(reports.questionId, practiceQuestions.id))
    .where(where.length ? and(...where) : undefined)
    .orderBy(desc(practiceQuestions.number))
    .limit(BANK_PAGE);
  const subjects = await db.selectDistinct({ subject: practiceQuestions.subject }).from(practiceQuestions).orderBy(practiceQuestions.subject);
  return { rows, subjects: subjects.map((s) => s.subject) };
}

export type QuestionDetail = {
  id: string;
  number: number;
  formatId: string;
  passageId: string | null;
  status: QuestionStatus;
  hasImage: boolean;
  reports: number;
  duplicateOf: number | null;
  draft: QuestionDraft;
};

export async function getQuestion(user: PracticeUser, id: string, db: Db = getDb()): Promise<QuestionDetail | null> {
  assertEditor(user);
  const [q] = await db
    .select({
      id: practiceQuestions.id,
      number: practiceQuestions.number,
      formatId: practiceQuestions.formatId,
      passageId: practiceQuestions.passageId,
      status: practiceQuestions.status,
      hasImage: sql<boolean>`${practiceQuestions.image} is not null`,
      duplicateOf: practiceQuestions.duplicateOf,
      subject: practiceQuestions.subject,
      topic: practiceQuestions.topic,
      level: practiceQuestions.level,
      type: practiceQuestions.type,
      stem: practiceQuestions.stem,
      options: practiceQuestions.options,
      correct: practiceQuestions.correct,
      accepted: practiceQuestions.accepted,
      explanation: practiceQuestions.explanation,
    })
    .from(practiceQuestions)
    .where(eq(practiceQuestions.id, id))
    .limit(1);
  if (!q) return null;
  const [open] = await db.select({ n: count() }).from(practiceReports).where(and(eq(practiceReports.questionId, id), isNull(practiceReports.closedAt)));
  // Back into the shape the form edits: letters, True/False, or "a|b".
  const answer =
    q.type === "fill_in" ? q.accepted.join("|") : q.type === "true_false" ? (q.correct[0] === 0 ? "True" : "False") : q.correct.map((i) => "ABCDE"[i]).join(",");
  return {
    id: q.id,
    number: q.number,
    formatId: q.formatId,
    passageId: q.passageId,
    status: q.status,
    hasImage: q.hasImage,
    reports: open?.n ?? 0,
    duplicateOf: q.duplicateOf,
    draft: { subject: q.subject, topic: q.topic, level: q.level, type: q.type, stem: q.stem, options: q.options, answer, explanation: q.explanation },
  };
}

export type QuestionInput = QuestionDraft & { formatId: string; passageId: string };

// Creates (id null) or changes a question. A change to a live question keeps it live: the
// editor saving it is the review.
export async function saveQuestion(user: PracticeUser, id: string | null, input: QuestionInput, db: Db = getDb()): Promise<string> {
  assertEditor(user);
  const checked = checkQuestion(input);
  if (!checked.ok) throw new InputError(`Check the question: ${checked.problem}.`);
  const [format] = await db.select({ id: practiceFormats.id }).from(practiceFormats).where(eq(practiceFormats.id, input.formatId)).limit(1);
  if (!format) throw new InputError("Choose an exam.");
  let passageId: string | null = null;
  if (input.passageId) {
    const [passage] = await db.select({ id: practicePassages.id }).from(practicePassages).where(eq(practicePassages.id, input.passageId)).limit(1);
    if (!passage) throw new InputError("That passage no longer exists.");
    passageId = passage.id;
  }
  const values = { ...checked.question, formatId: format.id, passageId, updatedAt: new Date() };
  if (id) {
    // Saving by hand settles a "possible duplicate" flag: the editor has looked at it.
    const done = await db.update(practiceQuestions).set({ ...values, duplicateOf: null }).where(eq(practiceQuestions.id, id)).returning({ id: practiceQuestions.id });
    if (done.length === 0) throw new InputError("That question no longer exists.");
    return id;
  }
  const [made] = await db.insert(practiceQuestions).values({ ...values, status: "in_review", createdBy: user.id }).returning({ id: practiceQuestions.id });
  return made.id;
}

export async function setStatus(user: PracticeUser, id: string, status: QuestionStatus, db: Db = getDb()): Promise<void> {
  assertEditor(user);
  if (!(status in STATUS_LABEL)) throw new InputError("Unknown status.");
  const done = await db
    .update(practiceQuestions)
    .set({ status, updatedAt: new Date(), ...(status === "live" ? { duplicateOf: null } : {}) })
    .where(eq(practiceQuestions.id, id))
    .returning({ id: practiceQuestions.id });
  if (done.length === 0) throw new InputError("That question no longer exists.");
}

// "Check" on a reported question: the editor has looked at the pupils' flags.
export async function closeReports(user: PracticeUser, id: string, db: Db = getDb()): Promise<number> {
  assertEditor(user);
  const done = await db
    .update(practiceReports)
    .set({ closedAt: new Date() })
    .where(and(eq(practiceReports.questionId, id), isNull(practiceReports.closedAt)))
    .returning({ id: practiceReports.id });
  return done.length;
}

// A diagram for the question (PNG or JPEG, at most 300 KB). null removes it.
export async function setImage(user: PracticeUser, id: string, image: { bytes: Buffer; type: string } | null, db: Db = getDb()): Promise<void> {
  assertEditor(user);
  if (image) {
    if (!IMAGE_TYPES.includes(image.type)) throw new InputError("Upload a PNG or JPEG picture.");
    if (image.bytes.length > MAX_IMAGE_BYTES) throw new InputError("The picture is larger than 300 KB. Make it smaller and try again.");
  }
  await db
    .update(practiceQuestions)
    .set({ image: image?.bytes ?? null, imageType: image?.type ?? null, updatedAt: new Date() })
    .where(eq(practiceQuestions.id, id));
}

// The diagram, for /practice/image/[id]. Learners only see live questions' pictures.
export async function questionImage(user: PracticeUser, id: string, db: Db = getDb()): Promise<{ bytes: Buffer; type: string } | null> {
  const [row] = await db
    .select({ image: practiceQuestions.image, type: practiceQuestions.imageType, status: practiceQuestions.status })
    .from(practiceQuestions)
    .where(eq(practiceQuestions.id, id))
    .limit(1);
  if (!row?.image || !row.type) return null;
  if (user.role !== "editor" && row.status !== "live") return null;
  return { bytes: row.image, type: row.type };
}
