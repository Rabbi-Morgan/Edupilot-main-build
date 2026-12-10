// The promotion sums (plan S14), as plain functions with no database so they can be checked by
// hand and in tests. Owner's answers (docs/sprints/S14/paused.md):
//   Term average   = the mean of the pupil's subject totals in one approved term, leaving out
//                    "grade only" subjects (the same average as the report card, S8).
//   Yearly average = the mean of the term averages of the APPROVED terms only. With 2 approved
//                    terms it is over those 2, and the screen says "2 of 3 terms".
//   Suggest repeat = yearly average below the level's pass mark, or a required subject whose
//                    yearly average is below it. Otherwise promote.
//   Needs decision = no approved scored term, or early years (rubric levels, no numbers).
// A suggestion is never an action: the Director decides, and nothing moves until applied.
import type { PromotionOutcome, PromotionSuggestion } from "@/db/schema";
import { averageOf } from "@/features/results/calc";

export const TERMS_IN_SESSION = 3;

// One approved term of one pupil: every subject's total (null = not complete).
export type TermScores = { subjects: { subjectId: string; total: number | null; gradeOnly: boolean }[] };

export type YearlyInput = {
  terms: TermScores[];
  passMark: number;
  required: { id: string; name: string }[];
  // False for early years: rubric levels have no average.
  scored: boolean;
};

export type YearlyResult = {
  average: number | null;
  termsUsed: number;
  belowRequired: string[];
  suggested: PromotionSuggestion;
};

export function termAverage(term: TermScores): number | null {
  return averageOf(term.subjects.filter((s) => !s.gradeOnly).map((s) => s.total));
}

export function yearlyResult(input: YearlyInput): YearlyResult {
  if (!input.scored) return { average: null, termsUsed: 0, belowRequired: [], suggested: "decide" };
  const averages = input.terms.map(termAverage).filter((a): a is number => a !== null);
  const average = averageOf(averages);
  if (average === null) return { average: null, termsUsed: 0, belowRequired: [], suggested: "decide" };

  // A required subject the pupil has no total in (e.g. does not take it) is not counted.
  const belowRequired = input.required
    .filter((subject) => {
      const totals = input.terms.map((t) => t.subjects.find((s) => s.subjectId === subject.id)?.total ?? null);
      const subjectAverage = averageOf(totals);
      return subjectAverage !== null && subjectAverage < input.passMark;
    })
    .map((s) => s.name);

  const suggested = average < input.passMark || belowRequired.length > 0 ? "repeat" : "promote";
  return { average, termsUsed: averages.length, belowRequired, suggested };
}

// What happens to the pupil: the Director's decision, else the suggestion.
export function finalOutcome(row: { suggested: PromotionSuggestion; decision: PromotionOutcome | null }): PromotionSuggestion {
  return row.decision ?? row.suggested;
}

// "Based on 2 of 3 terms" (owner's answer: the screen says how many terms it used).
export function termsNote(termsUsed: number): string {
  if (termsUsed === 0) return "No approved term";
  return termsUsed === TERMS_IN_SESSION ? "All 3 terms" : `Based on ${termsUsed} of ${TERMS_IN_SESSION} terms`;
}

// The arm a pupil goes to by default: the arm with the same name in the next class (5A → 6A),
// otherwise the first arm. Management can move anyone afterwards.
export function defaultArm(fromArmName: string, nextArms: { id: string; name: string }[]): string | null {
  const sorted = [...nextArms].sort((a, b) => a.name.localeCompare(b.name));
  return (sorted.find((a) => a.name === fromArmName) ?? sorted[0])?.id ?? null;
}

// Undo is allowed after applying, until the Director locks it or the next session's first term
// opens (owner's answer).
export function mayUndo(status: string, nextFirstTermStatus: string | null): boolean {
  return status === "applied" && (nextFirstTermStatus === null || nextFirstTermStatus === "upcoming");
}

export const OUTCOME_LABEL: Record<PromotionSuggestion | "graduate", string> = {
  promote: "Promote",
  repeat: "Repeat",
  decide: "Needs decision",
  graduate: "Graduate",
};
