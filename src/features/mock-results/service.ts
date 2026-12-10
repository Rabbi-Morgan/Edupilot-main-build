// Pupils' Edupilot Practice mock results inside the school app (S16, Figma A17.4 Practice
// results), view only. The rows arrive from Practice (src/features/practice/sync.ts) into the
// school's own table, mock_results. Who sees what (owner's choice, S16):
//   - management (Print report cards, Approve results, Edit any score): every class;
//   - a class teacher: their own class, every subject;
//   - a subject teacher: their classes, for the subjects they teach (matched by name);
//   - a parent: their own child (childMockResults).
// Listed by name, never ranked (Figma A17.4 "Listed by name, not ranked").
import { and, asc, desc, eq, inArray } from "drizzle-orm";
import { classArms, classes, mockResults, pupils, subjects } from "@/db/schema";
import { withSchool } from "@/db/tenant";
import { getDb, type Db } from "@/db/client";
import { assertCan, ForbiddenError, type Actor } from "@/features/permissions/actor";
import { requireMyChild } from "@/features/portal/children";
import { mayOpenReports, seesEveryClass } from "@/features/reports/access";
import { teachingOf } from "@/features/results/access";
import { armDisplayName } from "@/features/setup/arm-label";
import { toCsv } from "@/lib/csv";

// A topic is a school-wide weak topic when this many pupils have it (Figma A17.4 tile).
export const WEAK_TOPIC_PUPILS = 3;
const LIST_LIMIT = 500;

export type MockResultRow = {
  id: string;
  pupilId: string;
  pupilName: string;
  className: string;
  examName: string;
  subject: string;
  mockTitle: string;
  score: number;
  total: number;
  percent: number;
  weakTopics: string[];
  tabLeaves: number;
  minutesUsed: number;
  satAt: Date;
};

export type PracticeResults = {
  rows: MockResultRow[];
  examsSat: number;
  averagePercent: number | null;
  pupilsActive: number;
  weakTopics: string[];
};

export const mayViewPracticeResults = mayOpenReports;

const pct = (score: number, total: number) => (total > 0 ? Math.round((score / total) * 100) : 0);

export async function listPracticeResults(actor: Actor, db: Db = getDb()): Promise<PracticeResults> {
  if (!mayViewPracticeResults(actor)) throw new ForbiddenError("reports.print, or a teacher of the class");
  return withSchool(
    actor.schoolId,
    async (tx) => {
      const rows = await tx
        .select({
          id: mockResults.id,
          pupilId: mockResults.pupilId,
          firstName: pupils.firstName,
          lastName: pupils.lastName,
          armId: mockResults.classArmId,
          className: classes.name,
          armName: classArms.name,
          examName: mockResults.examName,
          subject: mockResults.subject,
          mockTitle: mockResults.mockTitle,
          score: mockResults.score,
          total: mockResults.total,
          weakTopics: mockResults.weakTopics,
          tabLeaves: mockResults.tabLeaves,
          minutesUsed: mockResults.minutesUsed,
          satAt: mockResults.satAt,
        })
        .from(mockResults)
        .innerJoin(pupils, eq(pupils.id, mockResults.pupilId))
        .leftJoin(classArms, eq(classArms.id, mockResults.classArmId))
        .leftJoin(classes, eq(classes.id, classArms.classId))
        .orderBy(desc(mockResults.satAt), asc(pupils.firstName))
        .limit(LIST_LIMIT);

      let visible = rows;
      if (!seesEveryClass(actor)) {
        const teaching = await teachingOf(tx, actor.userId);
        const subjectIds = [...teaching.subjectArms].map((k) => k.split(":")[1]);
        const names = subjectIds.length
          ? await tx.select({ id: subjects.id, name: subjects.name }).from(subjects).where(inArray(subjects.id, subjectIds))
          : [];
        const taught = new Set(
          [...teaching.subjectArms].map((k) => {
            const [armId, subjectId] = k.split(":");
            return `${armId}:${(names.find((n) => n.id === subjectId)?.name ?? "").trim().toLowerCase()}`;
          }),
        );
        visible = rows.filter(
          (r) => r.armId !== null && (teaching.classArms.has(r.armId) || taught.has(`${r.armId}:${r.subject.trim().toLowerCase()}`)),
        );
      }
      const list: MockResultRow[] = visible.map((r) => ({
        id: r.id,
        pupilId: r.pupilId,
        pupilName: `${r.firstName} ${r.lastName}`,
        className: r.className && r.armName ? armDisplayName(r.className, r.armName) : "—",
        examName: r.examName,
        subject: r.subject,
        mockTitle: r.mockTitle,
        score: r.score,
        total: r.total,
        percent: pct(r.score, r.total),
        weakTopics: r.weakTopics,
        tabLeaves: r.tabLeaves,
        minutesUsed: r.minutesUsed,
        satAt: r.satAt,
      }));
      // Shown by pupil name, newest first within a pupil.
      list.sort((a, b) => a.pupilName.localeCompare(b.pupilName) || b.satAt.getTime() - a.satAt.getTime());
      const pupilsByTopic = new Map<string, Set<string>>();
      for (const r of list) for (const t of r.weakTopics) pupilsByTopic.set(t, (pupilsByTopic.get(t) ?? new Set()).add(r.pupilId));
      return {
        rows: list,
        examsSat: list.length,
        averagePercent: list.length ? Math.round(list.reduce((s, r) => s + r.percent, 0) / list.length) : null,
        pupilsActive: new Set(list.map((r) => r.pupilId)).size,
        weakTopics: [...pupilsByTopic].filter(([, p]) => p.size >= WEAK_TOPIC_PUPILS).map(([t]) => t).sort(),
      };
    },
    db,
  );
}

// A parent's own child (the parent Results page). Not found for anyone else's child.
export async function childMockResults(actor: Actor, childId: string, db: Db = getDb()): Promise<MockResultRow[]> {
  assertCan(actor, "portal.view");
  return withSchool(
    actor.schoolId,
    async (tx) => {
      const child = await requireMyChild(tx, actor, childId);
      const rows = await tx
        .select()
        .from(mockResults)
        .where(and(eq(mockResults.pupilId, child.id)))
        .orderBy(desc(mockResults.satAt));
      return rows.map((r) => ({
        id: r.id,
        pupilId: r.pupilId,
        pupilName: child.name,
        className: child.className,
        examName: r.examName,
        subject: r.subject,
        mockTitle: r.mockTitle,
        score: r.score,
        total: r.total,
        percent: pct(r.score, r.total),
        weakTopics: r.weakTopics,
        tabLeaves: r.tabLeaves,
        minutesUsed: r.minutesUsed,
        satAt: r.satAt,
      }));
    },
    db,
  );
}

// The Export button (Figma A17.4): the same rows the page shows.
export function practiceResultsCsv(rows: MockResultRow[]): string {
  return toCsv([
    ["Pupil", "Class", "Exam", "Subject", "Mock", "Date", "Score", "Out of", "Percent", "Weak topics", "Left the exam (times)", "Minutes used"],
    ...rows.map((r) => [
      r.pupilName,
      r.className,
      r.examName,
      r.subject,
      r.mockTitle,
      r.satAt.toISOString().slice(0, 10),
      String(r.score),
      String(r.total),
      String(r.percent),
      r.weakTopics.join("; "),
      String(r.tabLeaves),
      String(r.minutesUsed),
    ]),
  ]);
}
