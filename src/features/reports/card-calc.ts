// The numbers on a report card, worked out from a class's results (plan S8). Plain functions
// with no database, so they can be checked by hand and in tests.
//   Subject total  = the sum of its component marks (S7, calc.ts: a percentage).
//   CA total       = every component except the exam; Exam = the component keyed "exam"
//                    (or the last one when no component is called Exam).
//   Pupil average  = the mean of the pupil's subject totals, leaving out "grade only"
//                    subjects (Figma A07.3c: Other subjects show a grade only).
//   Overall grade  = the band of the pupil average.
//   Class average  = per subject: the mean of the class's totals; overall: the mean of the
//                    pupils' averages. Highest mark = the highest total in the class.
//   Units (chart)  = a subject group (e.g. Literacy) or a subject on its own row; a unit's value
//                    is the mean of its subjects' totals.
// Pupils are never ranked: no positions are worked out here.
import type { SchemeBand, SchemeComponent } from "@/db/schema";
import { averageOf, bandFor, round1, totalOf } from "@/features/results/calc";

export type CardSubjectInfo = { id: string; name: string; group: string; gradeOnly: boolean };
export type CardResultInput = {
  pupilId: string;
  subjectId: string;
  marks: Record<string, number>;
  rubricLevel: number | null;
  comment: string;
};

export type CardSubjectRow = {
  id: string;
  name: string;
  group: string;
  gradeOnly: boolean;
  marks: Record<string, number>;
  caTotal: number | null;
  exam: number | null;
  total: number | null;
  grade: string;
  remark: string;
  comment: string;
  rubricLevel: number | null;
  classAverage: number | null;
  highest: number | null;
};

export type CardUnit = { name: string; pupil: number | null; classAverage: number | null };

export type PupilNumbers = {
  subjects: CardSubjectRow[];
  totalScore: number;
  outOf: number;
  average: number | null;
  grade: string;
  units: CardUnit[];
};

export type ClassNumbers = { pupils: Map<string, PupilNumbers>; classAverage: number | null };

export function examKeyOf(components: SchemeComponent[]): string | null {
  if (components.length === 0) return null;
  return (components.find((c) => c.key === "exam") ?? components[components.length - 1]).key;
}

function partTotal(marks: Record<string, number>, parts: SchemeComponent[]): number | null {
  return parts.length === 0 ? null : totalOf(marks, parts);
}

// Grouped subjects first (by group name), then subjects on their own row, then grade-only
// subjects: the order of Figma A07.3c. Inside each, by subject name.
export function cardOrder(a: CardSubjectInfo, b: CardSubjectInfo): number {
  const rank = (s: CardSubjectInfo) => (s.gradeOnly ? 2 : s.group ? 0 : 1);
  return rank(a) - rank(b) || a.group.localeCompare(b.group) || a.name.localeCompare(b.name);
}

export function unitName(subject: CardSubjectInfo): string {
  return subject.group || subject.name;
}

export function classNumbers(
  results: CardResultInput[],
  subjects: CardSubjectInfo[],
  components: SchemeComponent[],
  bands: SchemeBand[],
): ClassNumbers {
  const examKey = examKeyOf(components);
  const examPart = components.filter((c) => c.key === examKey);
  const caParts = components.filter((c) => c.key !== examKey);
  const subjectById = new Map(subjects.map((s) => [s.id, s]));

  // Per subject: every pupil's total, for the class average and the highest mark.
  const totalsBySubject = new Map<string, (number | null)[]>();
  for (const r of results) {
    const list = totalsBySubject.get(r.subjectId) ?? [];
    list.push(totalOf(r.marks, components));
    totalsBySubject.set(r.subjectId, list);
  }
  const subjectAverage = new Map<string, number | null>();
  const subjectHighest = new Map<string, number | null>();
  for (const [id, totals] of totalsBySubject) {
    subjectAverage.set(id, averageOf(totals));
    const done = totals.filter((t): t is number => t !== null);
    subjectHighest.set(id, done.length ? Math.max(...done) : null);
  }

  const byPupil = new Map<string, CardResultInput[]>();
  for (const r of results) byPupil.set(r.pupilId, [...(byPupil.get(r.pupilId) ?? []), r]);

  const pupils = new Map<string, PupilNumbers>();
  for (const [pupilId, rows] of byPupil) {
    const subjectRows: CardSubjectRow[] = rows
      .filter((r) => subjectById.has(r.subjectId))
      .map((r) => {
        const info = subjectById.get(r.subjectId)!;
        const total = totalOf(r.marks, components);
        const band = bandFor(total, bands);
        return {
          ...info,
          marks: r.marks,
          caTotal: partTotal(r.marks, caParts),
          exam: partTotal(r.marks, examPart),
          total,
          grade: band?.grade ?? "",
          remark: band?.remark ?? "",
          comment: r.comment,
          rubricLevel: r.rubricLevel,
          classAverage: subjectAverage.get(r.subjectId) ?? null,
          highest: subjectHighest.get(r.subjectId) ?? null,
        };
      })
      .sort(cardOrder);

    const counted = subjectRows.filter((s) => !s.gradeOnly && s.total !== null);
    const totalScore = round1(counted.reduce((sum, s) => sum + (s.total ?? 0), 0));
    const average = averageOf(counted.map((s) => s.total));
    pupils.set(pupilId, {
      subjects: subjectRows,
      totalScore,
      outOf: counted.length * 100,
      average,
      grade: bandFor(average, bands)?.grade ?? "",
      units: unitsOf(subjectRows),
    });
  }

  const classAverage = averageOf([...pupils.values()].map((p) => p.average));
  return { pupils, classAverage };
}

// One bar per group or ungrouped subject (grade-only subjects are left out).
function unitsOf(rows: CardSubjectRow[]): CardUnit[] {
  const units = new Map<string, CardSubjectRow[]>();
  for (const row of rows) {
    if (row.gradeOnly) continue;
    const name = unitName(row);
    units.set(name, [...(units.get(name) ?? []), row]);
  }
  return [...units].map(([name, list]) => ({
    name,
    pupil: averageOf(list.map((s) => s.total)),
    classAverage: averageOf(list.map((s) => s.classAverage)),
  }));
}

// "57.5" for half days, "58" for whole ones.
export function formatDays(days: number): string {
  return Number.isInteger(days) ? String(days) : days.toFixed(1);
}

// Age in whole years on a date (both "YYYY-MM-DD").
export function ageOn(dateOfBirth: string, on: string): number {
  const [by, bm, bd] = dateOfBirth.split("-").map(Number);
  const [y, m, d] = on.split("-").map(Number);
  return y - by - (m < bm || (m === bm && d < bd) ? 1 : 0);
}
