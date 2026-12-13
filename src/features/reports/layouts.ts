// Which report card each level prints, and how its subjects are grouped (owner's choice for
// S8: Figma's layouts). Set on Results → Report schemes → <level> → Report card.
//   classic           Figma A07.3: one A4 page, CA / Exam / Total / Grade / Remark.
//   subject_comments  Figma A07.3b: as classic, with each subject teacher's comment.
//   landscape         Figma A07.3c: Wakefield's two landscape pages with subject groups,
//                     highest mark, class average and the pupil-vs-class chart.
//   early_years       Figma A07.18: the rubric card. Always used for early years.
// Layouts are read when a card is shown, so a change applies to every card, past terms too
// (only marks and grade bands are frozen per term).
import { eq } from "drizzle-orm";
import { getDb, type Db } from "@/db/client";
import { reportLayouts, subjects, type ReportLayout } from "@/db/schema";
import { withSchool, type TenantTx } from "@/db/tenant";
import { auditAs } from "@/features/audit/record";
import { assertCan, type Actor } from "@/features/permissions/actor";
import { isRubricLevel } from "@/features/results/schemes";
import { isLevel, levelLabel, type Level } from "@/features/setup/levels";
import { InputError } from "@/lib/input-error";
import { readFeatures } from "@/features/school-features/read";

export type CardLayout = ReportLayout | "early_years";

export const LAYOUTS: { key: ReportLayout; label: string; hint: string }[] = [
  { key: "classic", label: "Classic", hint: "One A4 page: CA, exam, total, grade and remark per subject." },
  { key: "subject_comments", label: "With subject teacher comments", hint: "Classic, with each subject teacher's comment instead of the grade remark." },
  { key: "landscape", label: "Landscape (two pages)", hint: "Wakefield's card: subject groups, highest mark, class average and a pupil-vs-class chart." },
];

export const LAYOUT_LABEL: Record<CardLayout, string> = {
  classic: "Classic",
  subject_comments: "With subject comments",
  landscape: "Landscape",
  early_years: "Early years",
};

function isLayout(value: string): value is ReportLayout {
  return LAYOUTS.some((l) => l.key === value);
}

export async function layoutOf(tx: TenantTx, level: Level): Promise<CardLayout> {
  if (isRubricLevel(level)) return "early_years";
  const [row] = await tx.select({ layout: reportLayouts.layout }).from(reportLayouts).where(eq(reportLayouts.level, level));
  if (!row || !isLayout(row.layout)) return "classic";
  // Landscape cards switched off by the platform owner (Figma P01.8): print the classic card.
  if (row.layout === "landscape" && !(await readFeatures(tx)).landscapeCards) return "classic";
  return row.layout;
}

// The layouts a school may choose (landscape only while its switch is on).
export function layoutsFor(actor: Actor) {
  return LAYOUTS.filter((l) => l.key !== "landscape" || actor.school.features.landscapeCards);
}

export type SubjectDisplay = { id: string; name: string; group: string; gradeOnly: boolean };
export type ReportSettings = { layout: CardLayout; subjects: SubjectDisplay[] };

async function levelSubjects(tx: TenantTx, level: Level): Promise<SubjectDisplay[]> {
  return tx
    .select({ id: subjects.id, name: subjects.name, group: subjects.reportGroup, gradeOnly: subjects.gradeOnly })
    .from(subjects)
    .where(eq(subjects.level, level))
    .orderBy(subjects.name);
}

export async function getReportSettings(actor: Actor, level: string, db: Db = getDb()): Promise<ReportSettings> {
  assertCan(actor, "school.manage");
  if (!isLevel(level)) throw new InputError("Choose a school level.");
  return withSchool(actor.schoolId, async (tx) => ({ layout: await layoutOf(tx, level), subjects: await levelSubjects(tx, level) }), db);
}

export type ReportSettingsInput = { layout: string; subjects: { id: string; group: string; gradeOnly: boolean }[] };

export async function saveReportSettings(actor: Actor, level: string, input: ReportSettingsInput, db: Db = getDb()): Promise<void> {
  assertCan(actor, "school.manage");
  if (!isLevel(level)) throw new InputError("Choose a school level.");
  if (isRubricLevel(level)) throw new InputError("Early years always prints the early years report card.");
  if (!isLayout(input.layout)) throw new InputError("Choose a report card layout.");
  if (!layoutsFor(actor).some((l) => l.key === input.layout)) throw new InputError("Landscape report cards are not switched on for this school.");
  const layout = input.layout;
  const changes = input.subjects.map((s) => ({ ...s, group: s.group.trim().replace(/\s+/g, " ") }));
  for (const s of changes) {
    if (s.group.length > 30) throw new InputError(`${s.group}: keep the group name to 30 characters.`);
  }

  await withSchool(
    actor.schoolId,
    async (tx) => {
      const before = { layout: await layoutOf(tx, level), subjects: await levelSubjects(tx, level) };
      const known = new Map(before.subjects.map((s) => [s.id, s]));
      const values = { layout, updatedBy: actor.userId, updatedAt: new Date() };
      await tx
        .insert(reportLayouts)
        .values({ schoolId: actor.schoolId, level, ...values })
        .onConflictDoUpdate({ target: [reportLayouts.schoolId, reportLayouts.level], set: values });

      const oldValue: Record<string, string> = {};
      const newValue: Record<string, string> = {};
      if (before.layout !== layout) {
        oldValue.layout = LAYOUT_LABEL[before.layout];
        newValue.layout = LAYOUT_LABEL[layout];
      }
      const describe = (s: { group: string; gradeOnly: boolean }) => [s.group || "own row", s.gradeOnly ? "grade only" : ""].filter(Boolean).join(", ");
      for (const s of changes) {
        const old = known.get(s.id);
        // A subject of another level (or another school) is never changed here.
        if (!old || (old.group === s.group && old.gradeOnly === s.gradeOnly)) continue;
        await tx.update(subjects).set({ reportGroup: s.group, gradeOnly: s.gradeOnly }).where(eq(subjects.id, s.id));
        oldValue[old.name] = describe(old);
        newValue[old.name] = describe(s);
      }
      if (Object.keys(newValue).length === 0) return;
      await auditAs(tx, actor, {
        action: "report_layout.saved",
        summary: `Changed the ${levelLabel(level).toLowerCase()} report card`,
        recordType: "report_layout",
        recordLabel: `${levelLabel(level)} report card`,
        oldValue,
        newValue,
      });
    },
    db,
  );
}
