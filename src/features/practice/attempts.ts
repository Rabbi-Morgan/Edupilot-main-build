// Sitting a mock exam (Figma Q04), S16.
//   - One attempt per pupil and mock; opening it again carries on the same attempt.
//   - The timer is ends_at on the server. When it passes, the attempt is submitted as it is
//     (auto-submit): by the exam page, by any save that arrives late, or by the /jobs/tick
//     scheduler for a pupil who closed the browser.
//   - Each pupil gets their own question order and option order (anti-cheating).
//   - Leaving the tab is counted and shown with the result (owner's choice: warn and record).
//
// CENTRAL PRACTICE DATA: owner connection, no withSchool (src/db/schema/practice.ts). The
// school's copy of a linked pupil's result is written by sync.ts, inside withSchool.
import { and, asc, eq, inArray, isNull, lt, sql } from "drizzle-orm";
import { getDb, type Db } from "@/db/client";
import { practiceAttemptAnswers, practiceAttempts, practiceFormats, practiceMocks, practicePassages, practiceQuestions, type QuestionType } from "@/db/schema";
import { InputError } from "@/lib/input-error";
import type { PracticeUser } from "./accounts";
import { unlockedFormats } from "./codes";
import { GRACE_SECONDS, isPastGrace, secondsLeft, shuffle } from "./mock-rules";
import { mockName } from "./mocks";
import { isRight, TRUE_FALSE } from "./rules";
import { sendResultToSchool } from "./sync";

async function ownAttempt(db: Db, user: PracticeUser, attemptId: string) {
  const [attempt] = await db
    .select()
    .from(practiceAttempts)
    .where(and(eq(practiceAttempts.id, attemptId), eq(practiceAttempts.accountId, user.id)))
    .limit(1);
  if (!attempt) throw new InputError("That mock exam was not found.");
  return attempt;
}

// Starts the mock, or returns the attempt already started (one attempt per mock).
export async function startAttempt(user: PracticeUser, mockId: string, now = new Date(), db: Db = getDb(), pick?: (max: number) => number): Promise<string> {
  if (user.role !== "learner") throw new InputError("Mock exams are for pupils' accounts.");
  const [mock] = await db.select().from(practiceMocks).where(and(eq(practiceMocks.id, mockId), eq(practiceMocks.status, "live"))).limit(1);
  if (!mock) throw new InputError("That mock exam is not available.");
  const [existing] = await db
    .select({ id: practiceAttempts.id })
    .from(practiceAttempts)
    .where(and(eq(practiceAttempts.accountId, user.id), eq(practiceAttempts.mockId, mock.id)))
    .limit(1);
  if (existing) return existing.id;
  if (!(await unlockedFormats(db, user.id, now)).has(mock.formatId)) {
    throw new InputError("Redeem a code for this exam to unlock its mock exams.");
  }

  const questions = await db
    .select({ id: practiceQuestions.id, type: practiceQuestions.type, options: practiceQuestions.options })
    .from(practiceQuestions)
    .where(inArray(practiceQuestions.id, mock.questionIds));
  const order = shuffle(questions.map((q) => q.id), pick);
  const optionOrders: Record<string, number[]> = {};
  for (const q of questions) {
    // True / False keeps its order; typed answers have no options.
    optionOrders[q.id] = q.type === "single" || q.type === "multiple" ? shuffle(q.options.map((_, i) => i), pick) : q.type === "true_false" ? [0, 1] : [];
  }
  return db.transaction(async (tx) => {
    const [attempt] = await tx
      .insert(practiceAttempts)
      .values({
        accountId: user.id,
        mockId: mock.id,
        startedAt: now,
        endsAt: new Date(now.getTime() + mock.minutes * 60 * 1000),
        questionOrder: order,
        optionOrders,
        total: order.length,
      })
      .onConflictDoNothing()
      .returning({ id: practiceAttempts.id });
    // Started in another tab a moment ago: use that one.
    if (!attempt) {
      const [other] = await tx.select({ id: practiceAttempts.id }).from(practiceAttempts).where(and(eq(practiceAttempts.accountId, user.id), eq(practiceAttempts.mockId, mock.id)));
      return other.id;
    }
    if (order.length) await tx.insert(practiceAttemptAnswers).values(order.map((questionId) => ({ attemptId: attempt.id, questionId })));
    return attempt.id;
  });
}

export type ExamQuestion = {
  id: string;
  topic: string;
  level: string;
  type: QuestionType;
  stem: string;
  // In this pupil's order.
  options: string[];
  hasImage: boolean;
  passage: { title: string; body: string } | null;
  // Shown positions (fill_in: the typed text).
  chosen: number[] | string | null;
  flagged: boolean;
};

export type ExamView =
  | { finished: true }
  | {
      finished: false;
      attemptId: string;
      name: string;
      minutes: number;
      total: number;
      position: number; // 1-based
      secondsLeft: number;
      tabLeaves: number;
      // Per position: answered / flagged, for the question grid.
      grid: { answered: boolean; flagged: boolean }[];
      question: ExamQuestion;
    };

// Original option positions → the positions this pupil sees, and back.
const toShown = (order: number[], chosen: number[]) => chosen.map((i) => order.indexOf(i)).filter((i) => i >= 0).sort((a, b) => a - b);
const toOriginal = (order: number[], shown: number[]) => shown.map((i) => order[i]);

export async function examView(user: PracticeUser, attemptId: string, position: number, now = new Date(), db: Db = getDb()): Promise<ExamView> {
  const attempt = await ownAttempt(db, user, attemptId);
  if (attempt.submittedAt) return { finished: true };
  if (now >= attempt.endsAt) {
    await finishAttempt(db, attempt.id, true, now);
    return { finished: true };
  }
  const [mock] = await db
    .select({ subject: practiceMocks.subject, title: practiceMocks.title, minutes: practiceMocks.minutes, formatName: practiceFormats.name })
    .from(practiceMocks)
    .innerJoin(practiceFormats, eq(practiceFormats.id, practiceMocks.formatId))
    .where(eq(practiceMocks.id, attempt.mockId));
  const answers = await db.select().from(practiceAttemptAnswers).where(eq(practiceAttemptAnswers.attemptId, attempt.id));
  const order = attempt.questionOrder;
  const at = Math.min(Math.max(1, Math.trunc(position) || 1), order.length);
  const questionId = order[at - 1];
  const [q] = await db
    .select({
      id: practiceQuestions.id,
      topic: practiceQuestions.topic,
      level: practiceQuestions.level,
      type: practiceQuestions.type,
      stem: practiceQuestions.stem,
      options: practiceQuestions.options,
      hasImage: sql<boolean>`${practiceQuestions.image} is not null`,
      passageTitle: practicePassages.title,
      passageBody: practicePassages.body,
    })
    .from(practiceQuestions)
    .leftJoin(practicePassages, eq(practicePassages.id, practiceQuestions.passageId))
    .where(eq(practiceQuestions.id, questionId));
  const mine = answers.find((a) => a.questionId === questionId);
  const optionOrder = attempt.optionOrders[questionId] ?? [];
  const all = q.type === "true_false" ? TRUE_FALSE : q.options;
  return {
    finished: false,
    attemptId: attempt.id,
    name: mockName(mock),
    minutes: mock.minutes,
    total: order.length,
    position: at,
    secondsLeft: secondsLeft(attempt.endsAt, now),
    tabLeaves: attempt.tabLeaves,
    grid: order.map((id) => {
      const a = answers.find((x) => x.questionId === id);
      return { answered: hasAnswer(a?.chosen ?? null), flagged: a?.flagged ?? false };
    }),
    question: {
      id: q.id,
      topic: q.topic,
      level: q.level,
      type: q.type,
      stem: q.stem,
      options: q.type === "fill_in" ? [] : optionOrder.map((i) => all[i]),
      hasImage: q.hasImage,
      passage: q.passageTitle ? { title: q.passageTitle, body: q.passageBody ?? "" } : null,
      chosen: mine?.chosen == null ? null : typeof mine.chosen === "string" ? mine.chosen : toShown(optionOrder, mine.chosen),
      flagged: mine?.flagged ?? false,
    },
  };
}

const hasAnswer = (chosen: number[] | string | null) => (typeof chosen === "string" ? chosen.trim() !== "" : Array.isArray(chosen) && chosen.length > 0);

// Saves the answer on screen (positions as shown) and the review flag. Returns true when the
// time is already up: the attempt has then been submitted and nothing was saved.
export async function saveAnswer(
  user: PracticeUser,
  attemptId: string,
  questionId: string,
  shown: number[] | string | null,
  flagged: boolean,
  now = new Date(),
  db: Db = getDb(),
): Promise<boolean> {
  const attempt = await ownAttempt(db, user, attemptId);
  if (attempt.submittedAt) return true;
  if (isPastGrace(attempt.endsAt, now)) {
    await finishAttempt(db, attempt.id, true, now);
    return true;
  }
  const optionOrder = attempt.optionOrders[questionId];
  if (!optionOrder || !attempt.questionOrder.includes(questionId)) throw new InputError("That question is not in this mock.");
  let chosen: number[] | string | null = null;
  if (typeof shown === "string") chosen = shown.trim() ? shown.trim().slice(0, 200) : null;
  else if (Array.isArray(shown) && shown.length > 0) {
    if (shown.some((i) => !Number.isInteger(i) || i < 0 || i >= optionOrder.length)) throw new InputError("Choose one of the options.");
    chosen = toOriginal(optionOrder, [...new Set(shown)]);
  }
  await db
    .update(practiceAttemptAnswers)
    .set({ chosen, flagged })
    .where(and(eq(practiceAttemptAnswers.attemptId, attempt.id), eq(practiceAttemptAnswers.questionId, questionId)));
  return false;
}

// The exam page tells us each time the pupil leaves the tab. Counted, never blocking.
export async function recordTabLeave(user: PracticeUser, attemptId: string, db: Db = getDb()): Promise<number> {
  const [row] = await db
    .update(practiceAttempts)
    .set({ tabLeaves: sql`${practiceAttempts.tabLeaves} + 1` })
    .where(and(eq(practiceAttempts.id, attemptId), eq(practiceAttempts.accountId, user.id), isNull(practiceAttempts.submittedAt)))
    .returning({ tabLeaves: practiceAttempts.tabLeaves });
  return row?.tabLeaves ?? 0;
}

// "Submit exam", or the page's timer reaching 0:00. At or after the end it counts as the
// timer's auto-submit.
export async function submitAttempt(user: PracticeUser, attemptId: string, now = new Date(), db: Db = getDb()): Promise<void> {
  const attempt = await ownAttempt(db, user, attemptId);
  if (attempt.submittedAt) return;
  await finishAttempt(db, attempt.id, now >= attempt.endsAt, now);
}

// Marks the attempt once (a second call does nothing) and sends a linked pupil's result to
// their school.
export async function finishAttempt(db: Db, attemptId: string, auto: boolean, now: Date): Promise<void> {
  const done = await db.transaction(async (tx) => {
    // Locks the row so two submits at the same moment mark it once.
    const [attempt] = await tx.select().from(practiceAttempts).where(eq(practiceAttempts.id, attemptId)).for("update");
    if (!attempt || attempt.submittedAt) return false;
    const rows = await tx
      .select({ questionId: practiceAttemptAnswers.questionId, chosen: practiceAttemptAnswers.chosen, type: practiceQuestions.type, correct: practiceQuestions.correct, accepted: practiceQuestions.accepted })
      .from(practiceAttemptAnswers)
      .innerJoin(practiceQuestions, eq(practiceQuestions.id, practiceAttemptAnswers.questionId))
      .where(eq(practiceAttemptAnswers.attemptId, attempt.id))
      .orderBy(asc(practiceAttemptAnswers.questionId));
    let score = 0;
    for (const r of rows) {
      const right = r.chosen !== null && hasAnswer(r.chosen) && isRight(r, r.chosen);
      if (right) score += 1;
      await tx
        .update(practiceAttemptAnswers)
        .set({ isCorrect: right })
        .where(and(eq(practiceAttemptAnswers.attemptId, attempt.id), eq(practiceAttemptAnswers.questionId, r.questionId)));
    }
    // The timer's submit is dated when the time ran out, not when we noticed.
    const submittedAt = auto && now > attempt.endsAt ? attempt.endsAt : now;
    await tx.update(practiceAttempts).set({ score, submittedAt, autoSubmitted: auto }).where(eq(practiceAttempts.id, attempt.id));
    return true;
  });
  if (done) await sendResultToSchool(db, attemptId);
}

// For /jobs/tick: submits every attempt whose time (and grace) ran out, e.g. a pupil who
// closed the browser. Returns how many.
export async function finishExpiredAttempts(now = new Date(), db: Db = getDb()): Promise<number> {
  const cutoff = new Date(now.getTime() - GRACE_SECONDS * 1000);
  const expired = await db
    .select({ id: practiceAttempts.id })
    .from(practiceAttempts)
    .where(and(isNull(practiceAttempts.submittedAt), lt(practiceAttempts.endsAt, cutoff)));
  for (const a of expired) await finishAttempt(db, a.id, true, now);
  return expired.length;
}
