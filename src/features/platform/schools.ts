// Schools on the platform (Figma P01 Schools and onboarding, P01.2 Add school).
//
// CROSS-SCHOOL ACCESS: platform console. The console lists every school, so the reads here use
// the owner connection (no row-level security). They read only what describes a school (name,
// web address, status, how many pupils and Administrators), never a school's records: "School
// records stay hidden here" (P01). Every function takes the signed-in Owner, which only
// requireOwner() (session.ts) gives out. Writes into a school's own tables (its first
// Administrator) go through withSchool, like any school change.
import { randomUUID } from "node:crypto";
import { and, asc, count, eq } from "drizzle-orm";
import { getDb, type Db } from "@/db/client";
import { groups, pupils, schools, userGroups, users, type SchoolStatus } from "@/db/schema";
import { withSchool } from "@/db/tenant";
import { recordAudit } from "@/features/audit/record";
import { createAccountLink, INVITATION_DAYS, sendInvitationEmail } from "@/features/auth/account-links";
import { isValidEmail, normaliseEmail } from "@/features/auth/identifiers";
import { freeUsername } from "@/features/users/usernames";
import { InputError } from "@/lib/input-error";
import type { Owner } from "./accounts";
import { recordPlatformAudit } from "./audit";

export type SchoolRow = {
  id: string;
  name: string;
  slug: string;
  status: SchoolStatus;
  createdAt: Date;
  pupils: number;
  // Administrators who have set a password.
  activeAdmins: number;
};

// P01: every school, with its pupil count. Two grouped counts, not one query per school.
export async function listSchools(_owner: Owner, db: Db = getDb()): Promise<SchoolRow[]> {
  // CROSS-SCHOOL ACCESS: platform console (school list and counts only).
  const rows = await db
    .select({ id: schools.id, name: schools.name, slug: schools.slug, status: schools.status, createdAt: schools.createdAt })
    .from(schools)
    .orderBy(asc(schools.name));
  // CROSS-SCHOOL ACCESS: platform console (a count per school, no pupil details).
  const pupilCounts = await db
    .select({ schoolId: pupils.schoolId, n: count() })
    .from(pupils)
    .where(eq(pupils.status, "active"))
    .groupBy(pupils.schoolId);
  // CROSS-SCHOOL ACCESS: platform console (a count per school, no user details).
  const adminCounts = await db
    .select({ schoolId: users.schoolId, n: count() })
    .from(users)
    .innerJoin(userGroups, eq(userGroups.userId, users.id))
    .innerJoin(groups, and(eq(groups.id, userGroups.groupId), eq(groups.key, "administrator")))
    .where(eq(users.status, "active"))
    .groupBy(users.schoolId);
  const pupilsOf = new Map(pupilCounts.map((r) => [r.schoolId, Number(r.n)]));
  const adminsOf = new Map(adminCounts.map((r) => [r.schoolId, Number(r.n)]));
  return rows.map((r) => ({ ...r, pupils: pupilsOf.get(r.id) ?? 0, activeAdmins: adminsOf.get(r.id) ?? 0 }));
}

export type SchoolDetail = SchoolRow & { admins: { fullName: string; email: string; status: string }[] };

export async function getSchool(owner: Owner, schoolId: string, db: Db = getDb()): Promise<SchoolDetail | null> {
  const row = (await listSchools(owner, db)).find((s) => s.id === schoolId);
  if (!row) return null;
  // CROSS-SCHOOL ACCESS: platform console (the school's Administrators: name, email, status).
  const admins = await db
    .select({ fullName: users.fullName, email: users.email, status: users.status })
    .from(users)
    .innerJoin(userGroups, eq(userGroups.userId, users.id))
    .innerJoin(groups, and(eq(groups.id, userGroups.groupId), eq(groups.key, "administrator")))
    .where(eq(users.schoolId, schoolId))
    .orderBy(asc(users.fullName));
  return { ...row, admins };
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// The school's web address. Lower-case letters, numbers and hyphens; it is also the public
// application form's address (/apply/<slug>).
const SLUG = /^[a-z0-9](?:[a-z0-9-]{1,38}[a-z0-9])$/;
const RESERVED = new Set(["www", "app", "api", "console", "admin", "platform", "practice", "edupilot", "mail", "status"]);

export function slugProblem(slug: string): string | null {
  if (!SLUG.test(slug)) return "Use 3 to 40 lower-case letters, numbers or hyphens, starting and ending with a letter or number.";
  if (RESERVED.has(slug)) return "That web address is kept for Edupilot. Choose another.";
  return null;
}

// Suggests a web address from the school's name: "Greenfield Academy" → "greenfield-academy".
export function slugFromName(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40)
    .replace(/-+$/, "");
}

export type NewSchool = { name: string; slug: string; adminName: string; adminEmail: string };
export type AddedSchool = { schoolId: string; adminUserId: string; username: string; inviteToken: string };

// P01.2 Add school (steps 1 School and 3 Administrator; licence is not built yet).
// One transaction: the school (the database trigger edupilot_seed_school gives it its standard
// groups, profile and grading), the platform audit rows, then its first Administrator with a
// 30-day invitation link, as `npm run admin:create` does. The invitation email goes after the
// commit; the link is also returned so the owner can pass it on if email is not set up yet.
export async function addSchool(owner: Owner, input: NewSchool, db: Db = getDb(), now = new Date()): Promise<AddedSchool> {
  const name = input.name.trim().replace(/\s+/g, " ");
  const slug = input.slug.trim().toLowerCase();
  const adminName = input.adminName.trim().replace(/\s+/g, " ");
  const adminEmail = normaliseEmail(input.adminEmail);
  if (name.length < 3) throw new InputError("Enter the school's full name.");
  const problem = slugProblem(slug);
  if (problem) throw new InputError(problem);
  if (adminName.length < 2) throw new InputError("Enter the Administrator's full name.");
  if (!isValidEmail(adminEmail)) throw new InputError("Enter a valid email address for the Administrator.");

  const added = await db.transaction(async (tx) => {
    // CROSS-SCHOOL ACCESS: platform console (is the web address free?).
    const [taken] = await tx.select({ id: schools.id }).from(schools).where(eq(schools.slug, slug)).limit(1);
    if (taken) throw new InputError("Another school already uses this web address. Choose another.");

    const [school] = await tx.insert(schools).values({ name, slug, status: "onboarding" }).returning({ id: schools.id });
    const adminUserId = randomUUID();
    // Owner-only writes first: withSchool below switches this transaction to the school role.
    await recordPlatformAudit(tx, {
      owner,
      action: "school.added",
      summary: `Added ${name}`,
      school: { id: school.id, name },
      newValue: { name, slug, status: "onboarding" },
    });
    await recordPlatformAudit(tx, {
      owner,
      action: "school.admin_invited",
      summary: `Invited ${adminEmail} as the first Administrator (works for ${INVITATION_DAYS} days)`,
      school: { id: school.id, name },
      newValue: { fullName: adminName, email: adminEmail },
    });

    const { username, inviteToken } = await withSchool(
      school.id,
      async (stx) => {
        const username = await freeUsername(stx, adminEmail);
        await stx.insert(users).values({ id: adminUserId, schoolId: school.id, email: adminEmail, username, fullName: adminName, status: "invited" });
        const [adminGroup] = await stx.select({ id: groups.id }).from(groups).where(eq(groups.key, "administrator"));
        if (!adminGroup) throw new Error("The new school has no Administrator group: is the edupilot_seed_school trigger in place?");
        await stx.insert(userGroups).values({ schoolId: school.id, userId: adminUserId, groupId: adminGroup.id });
        const actorName = `${owner.fullName} (Platform Console)`;
        await recordAudit(stx, {
          schoolId: school.id,
          actorUserId: null,
          actorName,
          action: "user.admin_created",
          summary: "Made the school's first Administrator from the Platform Console",
          recordType: "user",
          recordId: adminUserId,
          recordLabel: adminName,
          newValue: { email: adminEmail, username, groups: ["administrator"] },
          source: "Platform Console",
        });
        const inviteToken = await createAccountLink(stx, { schoolId: school.id, userId: adminUserId, kind: "invitation", createdBy: null }, now);
        await recordAudit(stx, {
          schoolId: school.id,
          actorUserId: null,
          actorName,
          action: "auth.invitation_sent",
          summary: `Sent an invitation to ${adminEmail} (works for ${INVITATION_DAYS} days)`,
          recordType: "user",
          recordId: adminUserId,
          recordLabel: adminName,
          source: "Platform Console",
        });
        return { username, inviteToken };
      },
      tx,
    );
    return { schoolId: school.id, adminUserId, username, inviteToken };
  });

  // After the commit, so a failed email never undoes the school. The link is shown on screen too.
  await sendInvitationEmail({ email: adminEmail, fullName: adminName, username: added.username, schoolName: name }, added.inviteToken);
  return added;
}

// The owner suspends a school (nobody there can sign in; signed-in people are signed out at
// their next page) or lets it back in.
export async function setSchoolStatus(owner: Owner, schoolId: string, status: "active" | "suspended", db: Db = getDb()): Promise<void> {
  if (!UUID.test(schoolId)) throw new InputError("That school was not found.");
  await db.transaction(async (tx) => {
    // CROSS-SCHOOL ACCESS: platform console (one school's status).
    const [school] = await tx.select({ id: schools.id, name: schools.name, status: schools.status }).from(schools).where(eq(schools.id, schoolId)).for("update");
    if (!school) throw new InputError("That school was not found.");
    // Lifting a suspension returns a school whose Administrator never signed in to onboarding.
    // CROSS-SCHOOL ACCESS: platform console (does anyone at this school have a password?).
    const [someoneIn] = status === "active" ? await tx.select({ id: users.id }).from(users).where(and(eq(users.schoolId, schoolId), eq(users.status, "active"))).limit(1) : [];
    const next: SchoolStatus = status === "active" && !someoneIn ? "onboarding" : status;
    if (school.status === next) return;
    await tx.update(schools).set({ status: next }).where(eq(schools.id, schoolId));
    await recordPlatformAudit(tx, {
      owner,
      action: "school.status_changed",
      summary: next === "suspended" ? `Suspended ${school.name}` : `Let ${school.name} sign in again`,
      school: { id: school.id, name: school.name },
      oldValue: { status: school.status },
      newValue: { status: next },
    });
  });
}

// Counts for the P01 stat cards.
export function schoolTotals(rows: SchoolRow[]) {
  return {
    active: rows.filter((r) => r.status === "active").length,
    onboarding: rows.filter((r) => r.status === "onboarding").length,
    suspended: rows.filter((r) => r.status === "suspended").length,
    pupils: rows.reduce((sum, r) => sum + r.pupils, 0),
  };
}

