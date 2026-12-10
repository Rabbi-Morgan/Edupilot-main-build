// Rules for mock exams (S16) that need no database: codes, shuffling, building a paper,
// topic scores and the timer. Kept pure so tests can check them directly.
import { randomInt } from "node:crypto";

// ---- Codes (Figma Q06: "EDU-7K2M-9QX4") ----

// No 0/O or 1/I/L, so a code read aloud or copied from paper is not misread.
const CODE_LETTERS = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
export const MAX_BATCH = 2000;

export function makeCode(pick: (max: number) => number = randomInt): string {
  const part = () => Array.from({ length: 4 }, () => CODE_LETTERS[pick(CODE_LETTERS.length)]).join("");
  return `EDU-${part()}-${part()}`;
}

// What the pupil typed, tidied: capitals, no spaces, dashes put back. Null = not a code.
export function normaliseCode(typed: string): string | null {
  const plain = typed.toUpperCase().replace(/[^A-Z0-9]/g, "");
  const body = plain.startsWith("EDU") ? plain.slice(3) : plain;
  if (body.length !== 8) return null;
  return `EDU-${body.slice(0, 4)}-${body.slice(4)}`;
}

// ---- Order (anti-cheating: each pupil sees their own order) ----

export function shuffle<T>(items: readonly T[], pick: (max: number) => number = randomInt): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = pick(i + 1);
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

// The paper: `count` questions spread evenly over the topics (one from each topic in turn),
// chosen at random inside each topic, then put back in bank order so the paper reads well.
export function pickPaper(
  questions: { id: string; topic: string; number: number }[],
  count: number,
  pick: (max: number) => number = randomInt,
): string[] {
  const byTopic = new Map<string, { id: string; number: number }[]>();
  for (const q of questions) byTopic.set(q.topic, [...(byTopic.get(q.topic) ?? []), q]);
  const queues = [...byTopic.keys()].sort().map((topic) => shuffle(byTopic.get(topic)!, pick));
  const chosen: { id: string; number: number }[] = [];
  while (chosen.length < count && queues.some((q) => q.length > 0)) {
    for (const queue of queues) {
      if (chosen.length >= count) break;
      const next = queue.shift();
      if (next) chosen.push(next);
    }
  }
  return chosen.sort((a, b) => a.number - b.number).map((q) => q.id);
}

// ---- Results (Figma Q05) ----

// Below this share of right answers a topic is a "weak topic".
export const WEAK_BELOW = 0.5;

export type TopicScore = { topic: string; right: number; total: number };

export function topicScores(answers: { topic: string; isCorrect: boolean }[]): TopicScore[] {
  const map = new Map<string, TopicScore>();
  for (const a of answers) {
    const row = map.get(a.topic) ?? { topic: a.topic, right: 0, total: 0 };
    row.total += 1;
    if (a.isCorrect) row.right += 1;
    map.set(a.topic, row);
  }
  // Best first, as Figma Q05 lists them.
  return [...map.values()].sort((a, b) => b.right / b.total - a.right / a.total || a.topic.localeCompare(b.topic));
}

export function weakTopics(scores: TopicScore[]): string[] {
  return scores.filter((s) => s.right / s.total < WEAK_BELOW).map((s) => s.topic);
}

export const percentOf = (part: number, whole: number) => (whole > 0 ? Math.round((part / whole) * 100) : 0);

// ---- The timer (runs on the server: ends_at) ----

// Answers that arrive this soon after the end still count (a slow phone network).
export const GRACE_SECONDS = 30;

export function secondsLeft(endsAt: Date, now: Date): number {
  return Math.max(0, Math.floor((endsAt.getTime() - now.getTime()) / 1000));
}

export function isPastGrace(endsAt: Date, now: Date): boolean {
  return now.getTime() > endsAt.getTime() + GRACE_SECONDS * 1000;
}

export function minutesUsed(startedAt: Date, finishedAt: Date, endsAt: Date): number {
  const end = Math.min(finishedAt.getTime(), endsAt.getTime());
  return Math.max(1, Math.ceil((end - startedAt.getTime()) / 60000));
}

// Today's calendar date in Nigeria, "YYYY-MM-DD", for "valid until" checks.
export function lagosDay(now: Date): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Lagos", year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
}
