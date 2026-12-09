// Report schemes (Figma A07.4–A07.6): how each school level scores and grades results.
// Owner's choice for S7: one scheme per level. A level nobody has edited uses the defaults
// below with the school's grade bands (School setup → Grading). Early years has no scores: it
// uses the rubric levels.
// A term keeps a copy of the scheme it used (term_schemes), made when its first score for the
// level is saved, so editing a scheme applies from the next term and old results never change.
import { and, asc, desc, eq } from "drizzle-orm";
import { getDb, type Db } from "@/db/client";
import { gradeBands, reportSchemes, rubricLevels, termSchemes, type SchemeBand, type SchemeComponent } from "@/db/schema";
import { withSchool, type TenantTx } from "@/db/tenant";
import { auditAs } from "@/features/audit/record";
import { assertCan, type Actor } from "@/features/permissions/actor";
import { checkBands } from "@/features/setup/grading";
import { LEVELS, isLevel, levelLabel, type Level } from "@/features/setup/levels";
import { SetupInputError } from "@/features/setup/shared";
import { InputError } from "@/lib/input-error";

// Primary: Figma A07.1 (CA 1 20, CA 2 20, Exam 60). Secondary: Figma A07.5 (CA1–CA4 10 each,
// Exam 60). Each school changes these on Results → Report schemes.
const DEFAULT_COMPONENTS: Record<Level, SchemeComponent[]> = {
  early_years: [],
  primary: [
    { key: "ca1", name: "CA 1", max: 20 },
    { key: "ca2", name: "CA 2", max: 20 },
    { key: "exam", name: "Exam", max: 60 },
  ],
  junior_secondary: [
    { key: "ca1", name: "CA1", max: 10 },
    { key: "ca2", name: "CA2", max: 10 },
    { key: "ca3", name: "CA3", max: 10 },
    { key: "ca4", name: "CA4", max: 10 },
    { key: "exam", name: "Exam", max: 60 },
  ],
  senior_secondary: [
    { key: "ca1", name: "CA1", max: 10 },
    { key: "ca2", name: "CA2", max: 10 },
    { key: "ca3", name: "CA3", max: 10 },
    { key: "ca4", name: "CA4", max: 10 },
    { key: "exam", name: "Exam", max: 60 },
  ],
};

export const MAX_COMPONENTS = 8;

export type Scheme = {
  level: Level;
  components: SchemeComponent[];
  bands: SchemeBand[];
  passMark: number;
  // True when the school saved its own scheme; false = the defaults.
  stored: boolean;
};

export function isRubricLevel(level: string): boolean {
  return level === "early_years";
}

// "CA1 to CA4 + Exam" for lists (Figma A07.4, A07.8).
export function componentsLabel(components: SchemeComponent[]): string {
  if (components.length === 0) return "Rubric levels";
  if (components.length <= 3) return components.map((c) => c.name).join(" + ");
  const [first, ...rest] = components;
  const last = rest[rest.length - 1];
  const middle = rest.slice(0, -1);
  return `${first.name} to ${middle[middle.length - 1].name} + ${last.name}`;
}

async function schoolBands(tx: TenantTx): Promise<SchemeBand[]> {
  const rows = await tx
    .select({ grade: gradeBands.grade, min: gradeBands.minScore, max: gradeBands.maxScore, remark: gradeBands.remark })
    .from(gradeBands)
    .orderBy(desc(gradeBands.minScore));
  return rows;
}

export async function liveScheme(tx: TenantTx, level: Level): Promise<Scheme> {
  const [row] = await tx.select().from(reportSchemes).where(eq(reportSchemes.level, level));
  if (row) return { level, components: row.components, bands: row.bands, passMark: row.passMark, stored: true };
  return { level, components: DEFAULT_COMPONENTS[level], bands: await schoolBands(tx), passMark: 40, stored: false };
}

// The scheme a term uses for a level: its copy if scores were saved, otherwise today's scheme.
export async function termScheme(tx: TenantTx, termId: string, level: Level): Promise<Scheme> {
  const [copy] = await tx
    .select()
    .from(termSchemes)
    .where(and(eq(termSchemes.termId, termId), eq(termSchemes.level, level)));
  if (copy) return { level, components: copy.components, bands: copy.bands, passMark: copy.passMark, stored: true };
  return liveScheme(tx, level);
}

// Called before the term's first result for a level is saved.
export async function keepTermScheme(tx: TenantTx, schoolId: string, termId: string, level: Level): Promise<Scheme> {
  const scheme = await liveScheme(tx, level);
  await tx
    .insert(termSchemes)
    .values({ schoolId, termId, level, components: scheme.components, bands: scheme.bands, passMark: scheme.passMark })
    .onConflictDoNothing();
  return termScheme(tx, termId, level);
}

export async function rubricScale(tx: TenantTx): Promise<{ position: number; label: string }[]> {
  return tx
    .select({ position: rubricLevels.position, label: rubricLevels.label })
    .from(rubricLevels)
    .orderBy(asc(rubricLevels.position));
}

export async function listSchemes(actor: Actor, db: Db = getDb()): Promise<Scheme[]> {
  assertCan(actor, "school.manage");
  return withSchool(actor.schoolId, (tx) => Promise.all(LEVELS.map((l) => liveScheme(tx, l.key))), db);
}

export async function getScheme(actor: Actor, level: string, db: Db = getDb()): Promise<Scheme> {
  assertCan(actor, "school.manage");
  if (!isLevel(level)) throw new InputError("Choose a school level.");
  return withSchool(actor.schoolId, (tx) => liveScheme(tx, level), db);
}

export type ComponentInput = { key: string; name: string; max: number };
export type SchemeInput = { components: ComponentInput[]; bands: { grade: string; minScore: number; maxScore: number; remark: string }[]; passMark: number };

// A key for a new component, from its name ("CA 3" → "ca3"), never one already used.
function newKey(name: string, used: Set<string>): string {
  const base = name.toLowerCase().replace(/[^a-z0-9]/g, "") || "part";
  let key = base;
  for (let n = 2; used.has(key); n++) key = `${base}_${n}`;
  return key;
}

export function checkComponents(input: ComponentInput[]): SchemeComponent[] {
  const rows = input.map((c) => ({ ...c, name: c.name.trim(), key: c.key.trim() })).filter((c) => c.name || !Number.isNaN(c.max));
  if (rows.length === 0) throw new InputError("Add at least one component, e.g. Exam.");
  if (rows.length > MAX_COMPONENTS) throw new InputError(`A scheme has at most ${MAX_COMPONENTS} components.`);
  const names = new Set<string>();
  const used = new Set(rows.map((c) => c.key).filter(Boolean));
  const out: SchemeComponent[] = [];
  for (const c of rows) {
    if (!c.name) throw new InputError("Every component needs a name, e.g. CA1.");
    if (c.name.length > 20) throw new InputError(`${c.name}: keep the name to 20 characters.`);
    if (names.has(c.name.toLowerCase())) throw new InputError(`${c.name} is listed twice.`);
    names.add(c.name.toLowerCase());
    if (!Number.isInteger(c.max) || c.max < 1 || c.max > 100) throw new InputError(`${c.name}: max marks must be a whole number from 1 to 100.`);
    const key = c.key || newKey(c.name, used);
    used.add(key);
    out.push({ key, name: c.name, max: c.max });
  }
  const total = out.reduce((sum, c) => sum + c.max, 0);
  // Figma A07.5: "Total 100 marks". A total of 100 makes the subject total a percentage.
  if (total !== 100) throw new InputError(`The components must add up to 100 marks. They add up to ${total}.`);
  return out;
}

export async function saveScheme(actor: Actor, level: string, input: SchemeInput, db: Db = getDb()): Promise<void> {
  assertCan(actor, "school.manage");
  if (!isLevel(level)) throw new InputError("Choose a school level.");
  if (isRubricLevel(level)) {
    throw new InputError("Early years has no scores. Its rubric levels are in School setup → Grading.");
  }
  const components = checkComponents(input.components);
  let bands: SchemeBand[];
  try {
    bands = checkBands(input.bands).map((b) => ({ grade: b.grade, min: b.minScore, max: b.maxScore, remark: b.remark }));
  } catch (error) {
    // The S2 band rules throw their own error type; show the same message here.
    if (error instanceof SetupInputError) throw new InputError(error.message);
    throw error;
  }
  if (!Number.isInteger(input.passMark) || input.passMark < 0 || input.passMark > 100) {
    throw new InputError("The pass mark must be a whole number from 0 to 100.");
  }
  await withSchool(
    actor.schoolId,
    async (tx) => {
      const before = await liveScheme(tx, level);
      const values = { components, bands, passMark: input.passMark, updatedBy: actor.userId, updatedAt: new Date() };
      await tx
        .insert(reportSchemes)
        .values({ schoolId: actor.schoolId, level, ...values })
        .onConflictDoUpdate({ target: [reportSchemes.schoolId, reportSchemes.level], set: values });
      await auditAs(tx, actor, {
        action: "scheme.saved",
        summary: `Changed the ${levelLabel(level).toLowerCase()} report scheme`,
        recordType: "report_scheme",
        recordLabel: `${levelLabel(level)} scheme`,
        oldValue: { components: before.components, bands: before.bands, passMark: before.passMark },
        newValue: { components, bands, passMark: input.passMark },
      });
    },
    db,
  );
}
