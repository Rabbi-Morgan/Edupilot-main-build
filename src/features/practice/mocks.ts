// The mock builder for the practice team, and the list of mocks a learner may sit (S16).
// A mock is a fixed paper of live questions of one exam and subject, with a time limit.
//
// CENTRAL PRACTICE DATA: owner connection, no withSchool (src/db/schema/practice.ts).
import { and, asc, desc, eq, inArray } from "drizzle-orm";
import { getDb, type Db } from "@/db/client";
import { practiceAttempts, practiceFormats, practiceMocks, practiceQuestions, type MockStatus } from "@/db/schema";
import { InputError } from "@/lib/input-error";
import type { PracticeUser } from "./accounts";
import { unlockedFormats } from "./codes";
import { pickPaper } from "./mock-rules";
import { assertEditor } from "./rules";

export const MIN_QUESTIONS = 5;
export const MAX_QUESTIONS = 100;
export const MAX_MINUTES = 240;

export type MockRow = {
  id: string;
  formatId: string;
  formatName: string;
  subject: string;
  title: string;
  minutes: number;
  questions: number;
  status: MockStatus;
  attempts: number;
};

export const mockName = (m: { formatName: string; subject: string; title: string }) => `${m.formatName} ${m.subject} · ${m.title}`;

export async function listMocks(user: PracticeUser, db: Db = getDb()): Promise<MockRow[]> {
  assertEditor(user);
  const rows = await db
    .select({
      id: practiceMocks.id,
      formatId: practiceMocks.formatId,
      formatName: practiceFormats.name,
      subject: practiceMocks.subject,
      title: practiceMocks.title,
      minutes: practiceMocks.minutes,
      questionIds: practiceMocks.questionIds,
      status: practiceMocks.status,
    })
    .from(practiceMocks)
    .innerJoin(practiceFormats, eq(practiceFormats.id, practiceMocks.formatId))
    .orderBy(asc(practiceFormats.name), asc(practiceMocks.subject), asc(practiceMocks.number));
  const sat = await db.select({ mockId: practiceAttempts.mockId }).from(practiceAttempts);
  return rows.map(({ questionIds, ...m }) => ({ ...m, questions: questionIds.length, attempts: sat.filter((s) => s.mockId === m.id).length }));
}

export type MockInput = { formatId: string; subject: string; title: string; questions: string; minutes: string };

// Builds a new paper from the live questions of the exam and subject.
export async function buildMock(user: PracticeUser, input: MockInput, db: Db = getDb()): Promise<string> {
  assertEditor(user);
  const subject = input.subject.trim();
  const title = input.title.trim();
  const count = Number(input.questions);
  const minutes = Number(input.minutes);
  if (!subject) throw new InputError("Enter the subject, as it is written on the questions.");
  if (!title) throw new InputError("Enter a name for the mock, e.g. Mock 1.");
  if (!Number.isInteger(count) || count < MIN_QUESTIONS || count > MAX_QUESTIONS) throw new InputError(`A mock has ${MIN_QUESTIONS} to ${MAX_QUESTIONS} questions.`);
  if (!Number.isInteger(minutes) || minutes < 1 || minutes > MAX_MINUTES) throw new InputError(`The time is 1 to ${MAX_MINUTES} minutes.`);
  const [format] = await db.select({ id: practiceFormats.id }).from(practiceFormats).where(eq(practiceFormats.id, input.formatId)).limit(1);
  if (!format) throw new InputError("Choose the exam.");

  const live = await db
    .select({ id: practiceQuestions.id, topic: practiceQuestions.topic, number: practiceQuestions.number })
    .from(practiceQuestions)
    .where(and(eq(practiceQuestions.formatId, format.id), eq(practiceQuestions.subject, subject), eq(practiceQuestions.status, "live")));
  if (live.length < count) throw new InputError(`Only ${live.length} live ${subject} questions for this exam. Make more live, or ask for fewer.`);

  const [mock] = await db
    .insert(practiceMocks)
    .values({ formatId: format.id, subject, title, minutes, questionIds: pickPaper(live, count), createdBy: user.id })
    .returning({ id: practiceMocks.id });
  return mock.id;
}

// Live = learners with the exam unlocked can sit it. A mock that has been sat cannot go back
// to draft (results would point at a paper that changed).
export async function setMockStatus(user: PracticeUser, id: string, status: MockStatus, db: Db = getDb()): Promise<void> {
  assertEditor(user);
  if (status === "draft") {
    const [sat] = await db.select({ id: practiceAttempts.id }).from(practiceAttempts).where(eq(practiceAttempts.mockId, id)).limit(1);
    if (sat) throw new InputError("Pupils have sat this mock, so it stays live. Build a new mock instead.");
  }
  await db.update(practiceMocks).set({ status }).where(eq(practiceMocks.id, id));
}

// Deletes a draft that nobody has sat (a paper built by mistake).
export async function deleteMock(user: PracticeUser, id: string, db: Db = getDb()): Promise<void> {
  assertEditor(user);
  const [mock] = await db.select({ status: practiceMocks.status }).from(practiceMocks).where(eq(practiceMocks.id, id)).limit(1);
  if (!mock) return;
  if (mock.status !== "draft") throw new InputError("Only a draft mock can be deleted.");
  await db.delete(practiceMocks).where(eq(practiceMocks.id, id));
}

export type LearnerMock = {
  id: string;
  name: string;
  formatName: string;
  subject: string;
  title: string;
  minutes: number;
  questions: number;
  // Null = locked (redeem a code for this exam).
  unlockedUntil: string | null;
  attempt: { id: string; finished: boolean; score: number | null; total: number } | null;
};

// Every live mock of the exams this learner has unlocked or is preparing for (Figma Q02 "Next
// mock exam", the Mock exams tab). Locked ones show so the learner knows a code opens them.
export async function mocksFor(user: PracticeUser, now = new Date(), db: Db = getDb()): Promise<LearnerMock[]> {
  const unlocked = await unlockedFormats(db, user.id, now);
  const formatIds = [...new Set([...unlocked.keys(), ...(user.formatId ? [user.formatId] : [])])];
  if (formatIds.length === 0) return [];
  const mocks = await db
    .select({
      id: practiceMocks.id,
      formatId: practiceMocks.formatId,
      formatName: practiceFormats.name,
      subject: practiceMocks.subject,
      title: practiceMocks.title,
      minutes: practiceMocks.minutes,
      questionIds: practiceMocks.questionIds,
    })
    .from(practiceMocks)
    .innerJoin(practiceFormats, eq(practiceFormats.id, practiceMocks.formatId))
    .where(and(inArray(practiceMocks.formatId, formatIds), eq(practiceMocks.status, "live")))
    .orderBy(asc(practiceFormats.name), asc(practiceMocks.subject), asc(practiceMocks.number));
  const attempts = await db
    .select({ id: practiceAttempts.id, mockId: practiceAttempts.mockId, submittedAt: practiceAttempts.submittedAt, score: practiceAttempts.score, total: practiceAttempts.total })
    .from(practiceAttempts)
    .where(eq(practiceAttempts.accountId, user.id))
    .orderBy(desc(practiceAttempts.startedAt));
  return mocks.map((m) => {
    const a = attempts.find((x) => x.mockId === m.id);
    return {
      id: m.id,
      name: mockName(m),
      formatName: m.formatName,
      subject: m.subject,
      title: m.title,
      minutes: m.minutes,
      questions: m.questionIds.length,
      unlockedUntil: unlocked.get(m.formatId) ?? null,
      attempt: a ? { id: a.id, finished: a.submittedAt !== null, score: a.score, total: a.total } : null,
    };
  });
}

// For the builder: how many live questions each exam has per subject.
export async function liveSubjects(user: PracticeUser, db: Db = getDb()): Promise<{ formatName: string; subject: string; live: number }[]> {
  assertEditor(user);
  const rows = await db
    .select({ formatName: practiceFormats.name, subject: practiceQuestions.subject, id: practiceQuestions.id })
    .from(practiceQuestions)
    .innerJoin(practiceFormats, eq(practiceFormats.id, practiceQuestions.formatId))
    .where(eq(practiceQuestions.status, "live"));
  const map = new Map<string, { formatName: string; subject: string; live: number }>();
  for (const r of rows) {
    const key = `${r.formatName}|${r.subject}`;
    map.set(key, { formatName: r.formatName, subject: r.subject, live: (map.get(key)?.live ?? 0) + 1 });
  }
  return [...map.values()].sort((a, b) => a.formatName.localeCompare(b.formatName) || a.subject.localeCompare(b.subject));
}
