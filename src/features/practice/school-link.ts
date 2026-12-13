// The link between a school and Practice (Figma Q12 School link, A17.3 Open Practice).
//
// A parent presses "Practice" on a child in the portal (owner's choice, S15): we make (or
// find) that pupil's practice account and a one-time link valid for 5 minutes, and the
// browser lands in Practice signed in as the child, with no second login. Only the school
// name, class name and pupil name are shared: no scores, fees, contacts or attendance.
//
// The school side runs inside withSchool (the parent may only open their own child). The
// practice side is CENTRAL PRACTICE DATA on the owner connection.
import { practiceOrigin } from "@/features/school-address/server";
import { and, count, countDistinct, eq, gt, isNotNull, isNull, sql } from "drizzle-orm";
import { getDb, type Db } from "@/db/client";
import { practiceAccounts, practiceAnswers, practiceSchoolLinks, schools } from "@/db/schema";
import { withSchool } from "@/db/tenant";
import { assertCan, type Actor } from "@/features/permissions/actor";
import { requireMyChild } from "@/features/portal/children";
import { InputError } from "@/lib/input-error";
import { createPracticeSession, createToken, LINK_MINUTES, spendToken, type PracticeUser } from "./accounts";
import { assertEditor } from "./rules";

// Whether parents at this school see the Practice button.
export async function practiceOpenFor(schoolId: string, db: Db = getDb()): Promise<boolean> {
  const [link] = await db
    .select({ schoolId: practiceSchoolLinks.schoolId })
    .from(practiceSchoolLinks)
    .where(and(eq(practiceSchoolLinks.schoolId, schoolId), isNull(practiceSchoolLinks.pausedAt)))
    .limit(1);
  return Boolean(link);
}

// Returns the one-time URL to send the browser to.
export async function openPracticeForChild(actor: Actor, childId: string, now = new Date(), db: Db = getDb()): Promise<string> {
  assertCan(actor, "portal.view");
  const child = await withSchool(actor.schoolId, (tx) => requireMyChild(tx, actor, childId), db);
  if (!(await practiceOpenFor(actor.schoolId, db))) throw new InputError("Practice is not open for your school yet.");

  // One account per pupil; the name and class are refreshed each time (a class move shows).
  const [account] = await db
    .insert(practiceAccounts)
    .values({ fullName: child.name, schoolId: actor.schoolId, pupilId: child.id, className: child.className })
    .onConflictDoUpdate({
      target: [practiceAccounts.schoolId, practiceAccounts.pupilId],
      targetWhere: sql`${practiceAccounts.pupilId} is not null`,
      set: { fullName: child.name, className: child.className },
    })
    .returning({ id: practiceAccounts.id });
  const token = await createToken(db, account.id, "school_link", LINK_MINUTES, now);
  // S26: Practice has its own address (practice.edu-pilot.net); the parent is at the school's.
  return `${practiceOrigin()}/practice/enter?token=${encodeURIComponent(token)}`;
}

// /practice/enter: uses the link up and signs the browser in. Null = expired or used.
export async function enterWithLink(token: string, now = new Date(), db: Db = getDb()): Promise<string | null> {
  const accountId = await spendToken(db, token, "school_link", now);
  if (!accountId) return null;
  // A school paused since the link was made: the link no longer opens Practice.
  const [account] = await db.select({ schoolId: practiceAccounts.schoolId }).from(practiceAccounts).where(eq(practiceAccounts.id, accountId)).limit(1);
  if (!account?.schoolId || !(await practiceOpenFor(account.schoolId, db))) return null;
  return createPracticeSession(db, accountId, now);
}

export type SchoolLinkRow = {
  schoolId: string;
  name: string;
  status: "linked" | "paused" | "not_connected";
  pupils: number;
  activeThisWeek: number;
};

// Figma Q12. CROSS-SCHOOL ACCESS: the practice team sees every school's name and how many
// of its pupils use Practice. Nothing else about a school is read.
export async function listSchoolLinks(user: PracticeUser, now = new Date(), db: Db = getDb()): Promise<SchoolLinkRow[]> {
  assertEditor(user);
  const all = await db.select({ id: schools.id, name: schools.name }).from(schools).orderBy(schools.name);
  const links = await db.select().from(practiceSchoolLinks);
  const pupils = await db
    .select({ schoolId: practiceAccounts.schoolId, n: count() })
    .from(practiceAccounts)
    .where(isNotNull(practiceAccounts.schoolId))
    .groupBy(practiceAccounts.schoolId);
  const weekAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
  const active = await db
    .select({ schoolId: practiceAccounts.schoolId, n: countDistinct(practiceAnswers.accountId) })
    .from(practiceAnswers)
    .innerJoin(practiceAccounts, eq(practiceAccounts.id, practiceAnswers.accountId))
    .where(and(isNotNull(practiceAccounts.schoolId), gt(practiceAnswers.answeredAt, weekAgo)))
    .groupBy(practiceAccounts.schoolId);
  return all.map((s) => {
    const link = links.find((l) => l.schoolId === s.id);
    return {
      schoolId: s.id,
      name: s.name,
      status: !link ? "not_connected" : link.pausedAt ? "paused" : "linked",
      pupils: pupils.find((p) => p.schoolId === s.id)?.n ?? 0,
      activeThisWeek: active.find((a) => a.schoolId === s.id)?.n ?? 0,
    };
  });
}

// Connect, pause or resume a school. Pausing hides the parents' button and stops links.
export async function setSchoolLink(user: PracticeUser, schoolId: string, open: boolean, db: Db = getDb()): Promise<void> {
  assertEditor(user);
  const [school] = await db.select({ id: schools.id }).from(schools).where(eq(schools.id, schoolId)).limit(1);
  if (!school) throw new InputError("That school no longer exists.");
  await db
    .insert(practiceSchoolLinks)
    .values({ schoolId, pausedAt: open ? null : new Date() })
    .onConflictDoUpdate({ target: practiceSchoolLinks.schoolId, set: { pausedAt: open ? null : new Date() } });
}
