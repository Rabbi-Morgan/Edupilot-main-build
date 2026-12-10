// A learner's mock results (Figma Q05 Results and review, Q02 "Recent mock exams"), S16.
// Score, time used, topics best to weakest, progress against the learner's own earlier mocks
// (never against other pupils), and every answer with the right one and why.
//
// CENTRAL PRACTICE DATA: owner connection, no withSchool (src/db/schema/practice.ts).
import { and, asc, desc, eq, isNotNull } from "drizzle-orm";
import { getDb, type Db } from "@/db/client";
import { practiceAttemptAnswers, practiceAttempts, practiceFormats, practiceMocks, practiceQuestions, type QuestionType } from "@/db/schema";
import { InputError } from "@/lib/input-error";
import type { PracticeUser } from "./accounts";
import { minutesUsed, topicScores, weakTopics, type TopicScore } from "./mock-rules";
import { mockName } from "./mocks";
import { LETTERS, TRUE_FALSE } from "./rules";

export type ReviewRow = {
  position: number;
  topic: string;
  type: QuestionType;
  stem: string;
  options: string[]; // in the order the pupil saw them
  yours: string; // "C", "A, C", the typed text, or "" (not answered)
  correct: string;
  result: "correct" | "incorrect" | "unanswered";
  flagged: boolean;
  explanation: string;
};

export type AttemptResult = {
  id: string;
  name: string;
  formatId: string;
  subject: string;
  title: string;
  formatName: string;
  satAt: Date;
  minutes: number;
  minutesUsed: number;
  autoSubmitted: boolean;
  tabLeaves: number;
  score: number;
  total: number;
  flagged: number;
  unanswered: number;
  topics: TopicScore[];
  weakTopics: string[];
  // This learner's finished mocks of the same exam and subject, oldest first.
  progress: { id: string; title: string; satAt: Date; score: number; total: number }[];
  review: ReviewRow[];
};

const letters = (order: number[], original: number[], type: QuestionType) =>
  original
    .map((i) => order.indexOf(i))
    .filter((i) => i >= 0)
    .sort((a, b) => a - b)
    .map((i) => (type === "true_false" ? TRUE_FALSE[i] : LETTERS[i]))
    .join(", ");

// The marked attempt. Owner check: only the learner's own (or any, for the school sync).
export async function attemptResult(user: PracticeUser | null, attemptId: string, db: Db = getDb()): Promise<AttemptResult> {
  const [a] = await db
    .select({
      attempt: practiceAttempts,
      formatId: practiceMocks.formatId,
      subject: practiceMocks.subject,
      title: practiceMocks.title,
      minutes: practiceMocks.minutes,
      formatName: practiceFormats.name,
    })
    .from(practiceAttempts)
    .innerJoin(practiceMocks, eq(practiceMocks.id, practiceAttempts.mockId))
    .innerJoin(practiceFormats, eq(practiceFormats.id, practiceMocks.formatId))
    .where(eq(practiceAttempts.id, attemptId))
    .limit(1);
  if (!a || (user && a.attempt.accountId !== user.id)) throw new InputError("That mock exam was not found.");
  const attempt = a.attempt;
  if (!attempt.submittedAt || attempt.score === null) throw new InputError("This mock exam is not finished yet.");

  const answers = await db
    .select({
      questionId: practiceAttemptAnswers.questionId,
      chosen: practiceAttemptAnswers.chosen,
      flagged: practiceAttemptAnswers.flagged,
      isCorrect: practiceAttemptAnswers.isCorrect,
      topic: practiceQuestions.topic,
      type: practiceQuestions.type,
      stem: practiceQuestions.stem,
      options: practiceQuestions.options,
      correct: practiceQuestions.correct,
      accepted: practiceQuestions.accepted,
      explanation: practiceQuestions.explanation,
    })
    .from(practiceAttemptAnswers)
    .innerJoin(practiceQuestions, eq(practiceQuestions.id, practiceAttemptAnswers.questionId))
    .where(eq(practiceAttemptAnswers.attemptId, attempt.id));

  const review: ReviewRow[] = attempt.questionOrder.flatMap((id, i) => {
    const q = answers.find((x) => x.questionId === id);
    if (!q) return [];
    const order = attempt.optionOrders[id] ?? [];
    const all = q.type === "true_false" ? TRUE_FALSE : q.options;
    const answered = q.chosen !== null && (typeof q.chosen === "string" ? q.chosen.trim() !== "" : q.chosen.length > 0);
    return [
      {
        position: i + 1,
        topic: q.topic,
        type: q.type,
        stem: q.stem,
        options: q.type === "fill_in" ? [] : order.map((o) => all[o]),
        yours: !answered ? "" : typeof q.chosen === "string" ? q.chosen : letters(order, q.chosen as number[], q.type),
        correct: q.type === "fill_in" ? q.accepted[0] ?? "" : letters(order, q.correct, q.type),
        result: !answered ? "unanswered" : q.isCorrect ? "correct" : "incorrect",
        flagged: q.flagged,
        explanation: q.explanation,
      },
    ];
  });
  const topics = topicScores(answers.map((x) => ({ topic: x.topic, isCorrect: Boolean(x.isCorrect) })));

  const earlier = await db
    .select({ id: practiceAttempts.id, title: practiceMocks.title, satAt: practiceAttempts.submittedAt, score: practiceAttempts.score, total: practiceAttempts.total })
    .from(practiceAttempts)
    .innerJoin(practiceMocks, eq(practiceMocks.id, practiceAttempts.mockId))
    .where(and(eq(practiceAttempts.accountId, attempt.accountId), eq(practiceMocks.formatId, a.formatId), eq(practiceMocks.subject, a.subject), isNotNull(practiceAttempts.submittedAt)))
    .orderBy(asc(practiceAttempts.submittedAt));

  return {
    id: attempt.id,
    name: mockName(a),
    formatId: a.formatId,
    subject: a.subject,
    title: a.title,
    formatName: a.formatName,
    satAt: attempt.submittedAt,
    minutes: a.minutes,
    minutesUsed: minutesUsed(attempt.startedAt, attempt.submittedAt, attempt.endsAt),
    autoSubmitted: attempt.autoSubmitted,
    tabLeaves: attempt.tabLeaves,
    score: attempt.score,
    total: attempt.total,
    flagged: review.filter((r) => r.flagged).length,
    unanswered: review.filter((r) => r.result === "unanswered").length,
    topics,
    weakTopics: weakTopics(topics),
    progress: earlier.map((e) => ({ id: e.id, title: e.title, satAt: e.satAt!, score: e.score ?? 0, total: e.total })),
    review,
  };
}

export type AttemptRow = { id: string; name: string; satAt: Date | null; score: number | null; total: number; minutesUsed: number | null; finished: boolean };

// Every mock this learner has started, newest first (Figma Q02 "Recent mock exams", Results tab).
export async function myAttempts(user: PracticeUser, db: Db = getDb()): Promise<AttemptRow[]> {
  const rows = await db
    .select({
      id: practiceAttempts.id,
      startedAt: practiceAttempts.startedAt,
      endsAt: practiceAttempts.endsAt,
      submittedAt: practiceAttempts.submittedAt,
      score: practiceAttempts.score,
      total: practiceAttempts.total,
      subject: practiceMocks.subject,
      title: practiceMocks.title,
      formatName: practiceFormats.name,
    })
    .from(practiceAttempts)
    .innerJoin(practiceMocks, eq(practiceMocks.id, practiceAttempts.mockId))
    .innerJoin(practiceFormats, eq(practiceFormats.id, practiceMocks.formatId))
    .where(eq(practiceAttempts.accountId, user.id))
    .orderBy(desc(practiceAttempts.startedAt));
  return rows.map((r) => ({
    id: r.id,
    name: mockName(r),
    satAt: r.submittedAt,
    score: r.score,
    total: r.total,
    minutesUsed: r.submittedAt ? minutesUsed(r.startedAt, r.submittedAt, r.endsAt) : null,
    finished: r.submittedAt !== null,
  }));
}
