// Practice rules with no database: what makes a question valid, and whether an answer is
// right. Used by the editor's form, the CSV import and practice mode, and tested directly.
import type { FormatCategory, QuestionLevel, QuestionStatus, QuestionType } from "@/db/schema";
import { mathProblem } from "./math";

export const QUESTION_TYPES: { value: QuestionType; label: string }[] = [
  { value: "single", label: "Multiple choice (one answer)" },
  { value: "multiple", label: "Multiple answer" },
  { value: "true_false", label: "True or false" },
  { value: "fill_in", label: "Fill in the blank" },
];
export const LEVELS: { value: QuestionLevel; label: string }[] = [
  { value: "easy", label: "Easy" },
  { value: "medium", label: "Medium" },
  { value: "hard", label: "Hard" },
];
export const CATEGORIES: { value: FormatCategory; label: string }[] = [
  { value: "national", label: "Nigerian national" },
  { value: "international", label: "International" },
  { value: "school", label: "School-level" },
];
export const STATUS_LABEL: Record<QuestionStatus, string> = { draft: "Draft", in_review: "In review", live: "Live" };

export const LETTERS = ["A", "B", "C", "D", "E"];
// Figma Q09 "Error: only 3 options": choice questions need A to D; E is optional.
export const MIN_OPTIONS = 4;
export const TRUE_FALSE = ["True", "False"];

export type QuestionDraft = {
  subject: string;
  topic: string;
  level: string;
  type: string;
  stem: string;
  // Options A to E as typed; empty ones are dropped from the end.
  options: string[];
  // single / multiple: letters, e.g. "C" or "A,C". true_false: "True" or "False".
  // fill_in: accepted answers separated by "|", e.g. "Abuja|abuja city".
  answer: string;
  explanation: string;
};

export type CleanQuestion = {
  subject: string;
  topic: string;
  level: QuestionLevel;
  type: QuestionType;
  stem: string;
  options: string[];
  correct: number[];
  accepted: string[];
  explanation: string;
};

const isType = (v: string): v is QuestionType => QUESTION_TYPES.some((t) => t.value === v);
const isLevel = (v: string): v is QuestionLevel => LEVELS.some((l) => l.value === v);

// Either the cleaned question or the first problem, worded for the person fixing it.
export function checkQuestion(draft: QuestionDraft): { ok: true; question: CleanQuestion } | { ok: false; problem: string } {
  const fail = (problem: string) => ({ ok: false as const, problem });
  const subject = draft.subject.trim();
  const topic = draft.topic.trim();
  const stem = draft.stem.trim();
  const type = draft.type.trim().toLowerCase().replace(/[\s-]+/g, "_");
  const level = draft.level.trim().toLowerCase();
  const explanation = draft.explanation.trim();
  if (!stem) return fail("question text missing");
  if (!subject) return fail("subject missing");
  if (!topic) return fail("topic missing");
  if (!isType(type)) return fail("type must be single, multiple, true_false or fill_in");
  if (!isLevel(level)) return fail("level must be easy, medium or hard");

  // Drop empty options from the end only: a gap in the middle (A, B, _, D) is a mistake.
  const options = draft.options.map((o) => o.trim());
  while (options.length && !options[options.length - 1]) options.pop();
  const answer = draft.answer.trim();
  if (!answer) return fail("answer key missing");

  let correct: number[] = [];
  let accepted: string[] = [];
  let kept: string[] = [];
  if (type === "single" || type === "multiple") {
    if (options.some((o) => !o)) return fail("an option in the middle is empty");
    if (options.length < MIN_OPTIONS) return fail(`only ${options.length} options`);
    const letters = [...new Set(answer.toUpperCase().split(/[\s,;]+/).filter(Boolean))];
    correct = letters.map((l) => LETTERS.indexOf(l)).sort((a, b) => a - b);
    if (correct.some((i) => i < 0 || i >= options.length)) return fail(`answer key "${answer}" is not one of the options`);
    if (type === "single" && correct.length !== 1) return fail("multiple choice needs exactly one answer letter");
    if (type === "multiple" && correct.length < 2) return fail("multiple answer needs two or more letters, e.g. A,C");
    kept = options;
  } else if (type === "true_false") {
    const a = answer.toLowerCase();
    if (a !== "true" && a !== "false") return fail("answer must be True or False");
    correct = [a === "true" ? 0 : 1];
  } else {
    accepted = [...new Set(answer.split("|").map((a) => a.trim()).filter(Boolean))];
    if (accepted.length === 0) return fail("answer key missing");
  }

  for (const [label, text] of [["question", stem], ["explanation", explanation], ...kept.map((o, i) => [`option ${LETTERS[i]}`, o])]) {
    const problem = mathProblem(text);
    if (problem) return fail(`${label}: ${problem}`);
  }
  return { ok: true, question: { subject, topic, level, type, stem, options: kept, correct, accepted, explanation } };
}

// Fill-in answers are compared without case, extra spaces or a final full stop.
export function normaliseTyped(text: string): string {
  return text.trim().toLowerCase().replace(/\s+/g, " ").replace(/\.$/, "");
}

export function isRight(question: { type: QuestionType; correct: number[]; accepted: string[] }, chosen: number[] | string): boolean {
  if (question.type === "fill_in") {
    if (typeof chosen !== "string") return false;
    const typed = normaliseTyped(chosen);
    return typed !== "" && question.accepted.some((a) => normaliseTyped(a) === typed);
  }
  if (!Array.isArray(chosen)) return false;
  const picked = [...new Set(chosen)].sort((a, b) => a - b);
  return picked.length === question.correct.length && picked.every((v, i) => v === question.correct[i]);
}

// What the "Correct answer" line says, e.g. "C", "A and C", "True", "Abuja".
export function answerText(question: { type: QuestionType; correct: number[]; accepted: string[] }): string {
  if (question.type === "fill_in") return question.accepted[0] ?? "";
  if (question.type === "true_false") return TRUE_FALSE[question.correct[0]] ?? "";
  const letters = question.correct.map((i) => LETTERS[i]);
  return letters.length > 1 ? `${letters.slice(0, -1).join(", ")} and ${letters[letters.length - 1]}` : letters[0] ?? "";
}

// The same question typed twice: ignore case, spaces and punctuation.
export function stemKey(stem: string): string {
  return stem.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
}

// The editor-only parts of Practice. Learners never get past this.
export class NotEditorError extends Error {
  constructor() {
    super("Only the practice team can do that.");
    this.name = "NotEditorError";
  }
}

export function assertEditor(user: { role: string }): void {
  if (user.role !== "editor") throw new NotEditorError();
}
