// Free practice mode (Figma Q02 home, Q03 practice): pick a subject and topic, answer one
// question at a time, see at once whether it was right and why. Only live questions of the
// learner's chosen exam are used. No ranking: results are the learner's own.
//
// CENTRAL PRACTICE DATA: owner connection, no withSchool (src/db/schema/practice.ts).
import { and, asc, count, desc, eq, isNull, sql } from "drizzle-orm";
import { getDb, type Db } from "@/db/client";
import { practiceAnswers, practiceFormats, practicePassages, practiceQuestions, practiceReports, type QuestionLevel, type QuestionType } from "@/db/schema";
import { InputError } from "@/lib/input-error";
import type { PracticeUser } from "./accounts";
import { answerText, isRight } from "./rules";

export type SubjectProgress = { subject: string; live: number; answered: number };
export type LearnerHome = {
  format: { id: string; name: string; forClass: string } | null;
  subjects: SubjectProgress[];
  // Figma Q02 "Continue practising": the topic of the last answer.
  last: { subject: string; topic: string; answered: number; live: number } | null;
};

const liveIn = (formatId: string) => and(eq(practiceQuestions.formatId, formatId), eq(practiceQuestions.status, "live"));

export async function learnerHome(user: PracticeUser, db: Db = getDb()): Promise<LearnerHome> {
  if (!user.formatId) return { format: null, subjects: [], last: null };
  const [format] = await db
    .select({ id: practiceFormats.id, name: practiceFormats.name, forClass: practiceFormats.forClass })
    .from(practiceFormats)
    .where(eq(practiceFormats.id, user.formatId))
    .limit(1);
  if (!format) return { format: null, subjects: [], last: null };

  const subjects = await db
    .select({
      subject: practiceQuestions.subject,
      live: count(),
      answered: sql<number>`count(${practiceAnswers.questionId})::int`,
    })
    .from(practiceQuestions)
    .leftJoin(practiceAnswers, and(eq(practiceAnswers.questionId, practiceQuestions.id), eq(practiceAnswers.accountId, user.id)))
    .where(liveIn(format.id))
    .groupBy(practiceQuestions.subject)
    .orderBy(asc(practiceQuestions.subject));

  const [recent] = await db
    .select({ subject: practiceQuestions.subject, topic: practiceQuestions.topic })
    .from(practiceAnswers)
    .innerJoin(practiceQuestions, eq(practiceQuestions.id, practiceAnswers.questionId))
    .where(and(eq(practiceAnswers.accountId, user.id), liveIn(format.id)))
    .orderBy(desc(practiceAnswers.answeredAt))
    .limit(1);
  let last: LearnerHome["last"] = null;
  if (recent) {
    const topic = (await topicsOf(user, recent.subject, db)).find((t) => t.topic === recent.topic);
    if (topic) last = { subject: recent.subject, topic: recent.topic, answered: topic.answered, live: topic.live };
  }
  return { format, subjects, last };
}

export type TopicProgress = { topic: string; live: number; answered: number };

export async function topicsOf(user: PracticeUser, subject: string, db: Db = getDb()): Promise<TopicProgress[]> {
  if (!user.formatId) return [];
  return db
    .select({
      topic: practiceQuestions.topic,
      live: count(),
      answered: sql<number>`count(${practiceAnswers.questionId})::int`,
    })
    .from(practiceQuestions)
    .leftJoin(practiceAnswers, and(eq(practiceAnswers.questionId, practiceQuestions.id), eq(practiceAnswers.accountId, user.id)))
    .where(and(liveIn(user.formatId), eq(practiceQuestions.subject, subject)))
    .groupBy(practiceQuestions.topic)
    .orderBy(asc(practiceQuestions.topic));
}

export type QuestionView = {
  id: string;
  subject: string;
  topic: string;
  level: QuestionLevel;
  type: QuestionType;
  stem: string;
  options: string[];
  hasImage: boolean;
  passage: { title: string; body: string } | null;
  // Set once the learner has answered (instant feedback).
  feedback: { chosen: number[] | string; isCorrect: boolean; correct: number[]; answer: string; explanation: string } | null;
};

async function viewOf(db: Db, user: PracticeUser, where: ReturnType<typeof and>, withFeedback: boolean): Promise<QuestionView | null> {
  const [q] = await db
    .select({
      id: practiceQuestions.id,
      subject: practiceQuestions.subject,
      topic: practiceQuestions.topic,
      level: practiceQuestions.level,
      type: practiceQuestions.type,
      stem: practiceQuestions.stem,
      options: practiceQuestions.options,
      correct: practiceQuestions.correct,
      accepted: practiceQuestions.accepted,
      explanation: practiceQuestions.explanation,
      hasImage: sql<boolean>`${practiceQuestions.image} is not null`,
      passageTitle: practicePassages.title,
      passageBody: practicePassages.body,
      chosen: practiceAnswers.chosen,
      isCorrect: practiceAnswers.isCorrect,
    })
    .from(practiceQuestions)
    .leftJoin(practicePassages, eq(practicePassages.id, practiceQuestions.passageId))
    .leftJoin(practiceAnswers, and(eq(practiceAnswers.questionId, practiceQuestions.id), eq(practiceAnswers.accountId, user.id)))
    .where(where)
    // Unanswered first, in bank order; when all are answered, the one answered longest ago.
    .orderBy(sql`${practiceAnswers.answeredAt} nulls first`, asc(practiceQuestions.number))
    .limit(1);
  if (!q) return null;
  return {
    id: q.id,
    subject: q.subject,
    topic: q.topic,
    level: q.level,
    type: q.type,
    stem: q.stem,
    options: q.type === "true_false" ? ["True", "False"] : q.options,
    hasImage: q.hasImage,
    passage: q.passageTitle ? { title: q.passageTitle, body: q.passageBody ?? "" } : null,
    // The right answer is only sent after an answer, so it is never in the page beforehand.
    feedback:
      withFeedback && q.chosen !== null && q.isCorrect !== null
        ? { chosen: q.chosen, isCorrect: q.isCorrect, correct: q.correct, answer: answerText(q), explanation: q.explanation }
        : null,
  };
}

// The next question in a topic (no feedback: it is still to be answered).
export async function nextQuestion(user: PracticeUser, subject: string, topic: string, db: Db = getDb()): Promise<QuestionView | null> {
  if (!user.formatId) return null;
  return viewOf(db, user, and(liveIn(user.formatId), eq(practiceQuestions.subject, subject), eq(practiceQuestions.topic, topic)), false);
}

// A question just answered, with the feedback.
export async function answeredQuestion(user: PracticeUser, id: string, db: Db = getDb()): Promise<QuestionView | null> {
  if (!user.formatId) return null;
  return viewOf(db, user, and(liveIn(user.formatId), eq(practiceQuestions.id, id)), true);
}

// Saves the learner's answer (the latest one counts) and says whether it was right.
export async function answerQuestion(user: PracticeUser, id: string, chosen: number[] | string, db: Db = getDb()): Promise<boolean> {
  if (!user.formatId) throw new InputError("Choose your exam first.");
  const [q] = await db
    .select({ type: practiceQuestions.type, correct: practiceQuestions.correct, accepted: practiceQuestions.accepted, options: practiceQuestions.options })
    .from(practiceQuestions)
    .where(and(eq(practiceQuestions.id, id), liveIn(user.formatId)))
    .limit(1);
  if (!q) throw new InputError("That question is no longer available.");
  if (q.type === "fill_in" ? typeof chosen !== "string" || !chosen.trim() : !Array.isArray(chosen) || chosen.length === 0) {
    throw new InputError(q.type === "fill_in" ? "Type your answer first." : "Choose an answer first.");
  }
  const size = q.type === "true_false" ? 2 : q.options.length;
  if (Array.isArray(chosen) && chosen.some((i) => !Number.isInteger(i) || i < 0 || i >= size)) throw new InputError("Choose one of the options.");
  const isCorrect = isRight(q, chosen);
  await db
    .insert(practiceAnswers)
    .values({ accountId: user.id, questionId: id, chosen, isCorrect })
    .onConflictDoUpdate({ target: [practiceAnswers.accountId, practiceAnswers.questionId], set: { chosen, isCorrect, answeredAt: new Date() } });
  return isCorrect;
}

// "Flag question": a possible mistake for the practice team. One open flag per learner.
export async function flagQuestion(user: PracticeUser, id: string, db: Db = getDb()): Promise<void> {
  const [q] = await db.select({ id: practiceQuestions.id }).from(practiceQuestions).where(and(eq(practiceQuestions.id, id), eq(practiceQuestions.status, "live"))).limit(1);
  if (!q) throw new InputError("That question is no longer available.");
  const [open] = await db
    .select({ id: practiceReports.id })
    .from(practiceReports)
    .where(and(eq(practiceReports.questionId, id), eq(practiceReports.accountId, user.id), isNull(practiceReports.closedAt)))
    .limit(1);
  if (!open) await db.insert(practiceReports).values({ questionId: id, accountId: user.id });
}
