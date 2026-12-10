// Exam formats (Figma Q08) and reading passages: the lists questions point at.
//
// CENTRAL PRACTICE DATA: owner connection, no withSchool (src/db/schema/practice.ts).
import { asc, count, eq, ne, and } from "drizzle-orm";
import { getDb, type Db } from "@/db/client";
import { practiceFormats, practicePassages, practiceQuestions, type FormatCategory } from "@/db/schema";
import { InputError } from "@/lib/input-error";
import type { PracticeUser } from "./accounts";
import { mathProblem } from "./math";
import { assertEditor, CATEGORIES } from "./rules";

export type FormatRow = { id: string; name: string; category: FormatCategory; forClass: string; questions: number; live: number };

// Anyone signed in may read formats (learners pick one on their home page).
export async function listFormats(db: Db = getDb()): Promise<FormatRow[]> {
  const formats = await db.select().from(practiceFormats).orderBy(asc(practiceFormats.name));
  const counts = await db
    .select({ formatId: practiceQuestions.formatId, status: practiceQuestions.status, n: count() })
    .from(practiceQuestions)
    .groupBy(practiceQuestions.formatId, practiceQuestions.status);
  return formats.map((f) => {
    const mine = counts.filter((c) => c.formatId === f.id);
    return {
      id: f.id,
      name: f.name,
      category: f.category,
      forClass: f.forClass,
      questions: mine.reduce((sum, c) => sum + c.n, 0),
      live: mine.filter((c) => c.status === "live").reduce((sum, c) => sum + c.n, 0),
    };
  });
}

export type FormatInput = { name: string; category: string; forClass: string };

function cleanFormat(input: FormatInput): { name: string; category: FormatCategory; forClass: string } {
  const name = input.name.trim();
  const forClass = input.forClass.trim();
  if (name.length < 2) throw new InputError("Enter the exam's name, e.g. BECE.");
  const category = CATEGORIES.find((c) => c.value === input.category)?.value;
  if (!category) throw new InputError("Choose national, international or school-level.");
  return { name, category, forClass };
}

export async function saveFormat(user: PracticeUser, id: string | null, input: FormatInput, db: Db = getDb()): Promise<void> {
  assertEditor(user);
  const values = cleanFormat(input);
  const [clash] = await db
    .select({ id: practiceFormats.id })
    .from(practiceFormats)
    .where(id ? and(eq(practiceFormats.name, values.name), ne(practiceFormats.id, id)) : eq(practiceFormats.name, values.name))
    .limit(1);
  if (clash) throw new InputError(`There is already an exam called ${values.name}.`);
  if (id) {
    const done = await db.update(practiceFormats).set(values).where(eq(practiceFormats.id, id)).returning({ id: practiceFormats.id });
    if (done.length === 0) throw new InputError("That exam no longer exists.");
  } else {
    await db.insert(practiceFormats).values(values);
  }
}

export type PassageRow = { id: string; title: string; body: string };

export async function listPassages(user: PracticeUser, db: Db = getDb()): Promise<PassageRow[]> {
  assertEditor(user);
  return db.select({ id: practicePassages.id, title: practicePassages.title, body: practicePassages.body }).from(practicePassages).orderBy(asc(practicePassages.title));
}

export async function savePassage(user: PracticeUser, id: string | null, input: { title: string; body: string }, db: Db = getDb()): Promise<void> {
  assertEditor(user);
  const title = input.title.trim();
  const body = input.body.trim();
  if (!title) throw new InputError("Give the passage a title.");
  if (body.length < 20) throw new InputError("Paste the passage text.");
  const problem = mathProblem(body);
  if (problem) throw new InputError(`Passage: ${problem}.`);
  const [clash] = await db.select({ id: practicePassages.id }).from(practicePassages).where(eq(practicePassages.title, title)).limit(1);
  if (clash && clash.id !== id) throw new InputError("Another passage has this title.");
  if (id) await db.update(practicePassages).set({ title, body }).where(eq(practicePassages.id, id));
  else await db.insert(practicePassages).values({ title, body });
}
