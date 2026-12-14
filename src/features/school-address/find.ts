// S26 "Find your school" at the shared address (app.edu-pilot.net).
//
// CROSS-SCHOOL ACCESS: the visitor has not chosen a school yet, so this searches school names on
// the owner connection: name and address only, at most 8, for 2 or more letters typed.
import { asc, ilike } from "drizzle-orm";
import { getDb, type Db } from "@/db/client";
import { schools } from "@/db/schema";

export const FIND_MIN_LETTERS = 2;
const FIND_MAX = 8;

export async function findSchools(text: string, db: Db = getDb()): Promise<{ name: string; slug: string }[]> {
  const words = text.trim().replace(/[%_\\]/g, "").replace(/\s+/g, " ");
  if (words.length < FIND_MIN_LETTERS) return [];
  return db
    .select({ name: schools.name, slug: schools.slug })
    .from(schools)
    .where(ilike(schools.name, `%${words}%`))
    .orderBy(asc(schools.name))
    .limit(FIND_MAX);
}
