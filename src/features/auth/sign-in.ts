// Sign in with an identifier and a password (staff and parents). The identifier may be a
// username, an email address, or (for parents) a child's School ID.
//
// CROSS-SCHOOL ACCESS: before sign-in we only know what the person typed, which may match
// accounts at several schools. This file therefore uses the owner connection (no RLS) and
// always filters by the exact username, email, School ID or user id. It is also the only code
// (with account-links.ts and my-password.ts) that reads user_passwords, which the app's role
// cannot read at all. Do not copy this pattern elsewhere; everything after sign-in goes
// through withSchool().
import { and, eq, inArray, ne, or, sql } from "drizzle-orm";
import type { Db } from "@/db/client";
import { families, groups, guardians, pupils, schools, userGroups, userPasswords, users } from "@/db/schema";
import { recordAudit } from "@/features/audit/record";
import { describeDevice } from "./device";
import { identifierKind, normaliseEmail } from "./identifiers";
import { verifyAgainstNothing, verifyPassword } from "./password";
import { createSession } from "./sessions";

// Brief: lock an account for 15 minutes after 10 failed attempts.
export const MAX_FAILED_SIGN_INS = 10;
export const LOCK_MINUTES = 15;
// One identifier never matches more accounts than this (the same email at a few schools).
const MAX_MATCHES = 5;

export type Account = {
  id: string;
  schoolId: string;
  schoolName: string;
  schoolSlug: string;
  fullName: string;
  email: string;
  username: string;
  status: "invited" | "active" | "disabled";
  lockedUntil: Date | null;
  hash: string | null;
};

// Every account (not disabled) the identifier can mean:
//   - with "@": the email;
//   - otherwise: the username, or the Parent accounts of the guardians of the active pupil with
//     that School ID (guardians are linked to accounts by email, as in the parent portal).
export async function accountsFor(db: Db, identifier: string): Promise<Account[]> {
  const kind = identifierKind(identifier);
  if (kind === "empty") return [];
  const value = normaliseEmail(identifier);

  let match;
  if (kind === "email") {
    match = eq(users.email, value);
  } else {
    const parentsOfPupil = db
      .select({ id: users.id })
      .from(pupils)
      .innerJoin(families, eq(families.id, pupils.familyId))
      .innerJoin(guardians, eq(guardians.familyId, families.id))
      .innerJoin(users, and(eq(users.schoolId, pupils.schoolId), sql`${users.email} = lower(${guardians.email})`))
      .innerJoin(userGroups, eq(userGroups.userId, users.id))
      .innerJoin(groups, and(eq(groups.id, userGroups.groupId), eq(groups.key, "parent")))
      .where(and(sql`lower(${pupils.admissionNumber}) = ${value}`, eq(pupils.status, "active")));
    match = or(eq(users.username, value), inArray(users.id, parentsOfPupil));
  }

  return db
    .select({
      id: users.id,
      schoolId: users.schoolId,
      schoolName: schools.name,
      schoolSlug: schools.slug,
      fullName: users.fullName,
      email: users.email,
      username: users.username,
      status: users.status,
      lockedUntil: users.lockedUntil,
      hash: userPasswords.hash,
    })
    .from(users)
    .innerJoin(schools, eq(schools.id, users.schoolId))
    .leftJoin(userPasswords, eq(userPasswords.userId, users.id))
    // A school the platform owner suspended: nobody there can sign in or reset a password.
    .where(and(match, ne(users.status, "disabled"), ne(schools.status, "suspended")))
    .orderBy(schools.name)
    .limit(MAX_MATCHES);
}

export type SignInResult =
  | { ok: true; sessionToken: string; userId: string; schoolId: string }
  | { ok: false; reason: "invalid" }
  // The same identifier and password open accounts at two schools: the person picks one.
  | { ok: false; reason: "choose"; schools: { id: string; name: string }[] };

const isLocked = (a: { lockedUntil: Date | null }, now: Date) => a.lockedUntil !== null && a.lockedUntil > now;

export async function signInWithPassword(
  db: Db,
  input: { identifier: string; password: string; schoolId?: string },
  userAgent: string | null,
  now = new Date(),
): Promise<SignInResult> {
  let candidates = (await accountsFor(db, input.identifier)).filter((a) => a.status === "active" && a.hash);
  if (input.schoolId) candidates = candidates.filter((a) => a.schoolId === input.schoolId);
  if (candidates.length === 0 || !input.password) {
    await verifyAgainstNothing(input.password);
    return { ok: false, reason: "invalid" };
  }

  const matched: Account[] = [];
  for (const account of candidates) {
    if (await verifyPassword(input.password, account.hash!)) matched.push(account);
  }

  if (matched.length === 0) {
    // A wrong password counts against every account the identifier means (not already locked).
    // When one account matched, nothing counts: a person at two schools with two passwords
    // must not lock their other account by signing in normally.
    for (const account of candidates) if (!isLocked(account, now)) await countFailure(db, account, now);
    return { ok: false, reason: "invalid" };
  }

  // A locked account stays locked even with the right password, and says nothing different.
  const open = matched.filter((a) => !isLocked(a, now));
  if (open.length === 0) return { ok: false, reason: "invalid" };
  if (open.length > 1) return { ok: false, reason: "choose", schools: open.map((a) => ({ id: a.schoolId, name: a.schoolName })) };
  return completeSignIn(db, open[0], userAgent, now);
}

async function countFailure(db: Db, account: Account, now: Date) {
  const lockUntil = new Date(now.getTime() + LOCK_MINUTES * 60_000);
  // One statement, so two wrong passwords at the same moment both count.
  const [row] = await db
    .update(users)
    .set({
      failedSignIns: sql`case when ${users.failedSignIns} + 1 >= ${MAX_FAILED_SIGN_INS} then 0 else ${users.failedSignIns} + 1 end`,
      lockedUntil: sql`case when ${users.failedSignIns} + 1 >= ${MAX_FAILED_SIGN_INS} then ${lockUntil.toISOString()}::timestamptz else ${users.lockedUntil} end`,
    })
    .where(eq(users.id, account.id))
    .returning({ failedSignIns: users.failedSignIns });
  if (row?.failedSignIns !== 0) return;
  await recordAudit(db, {
    schoolId: account.schoolId,
    actorUserId: null,
    actorName: "Unknown",
    action: "auth.locked",
    summary: `Locked for ${LOCK_MINUTES} minutes after ${MAX_FAILED_SIGN_INS} wrong passwords`,
    recordType: "user",
    recordId: account.id,
    recordLabel: account.fullName,
    result: "blocked",
  });
}

// Opens a session. Shared with the invitation and reset pages (account-links.ts).
export async function completeSignIn(
  db: Db,
  account: { id: string; schoolId: string; fullName: string },
  userAgent: string | null,
  now = new Date(),
): Promise<SignInResult & { ok: true }> {
  return db.transaction(async (tx) => {
    await tx.update(users).set({ failedSignIns: 0, lockedUntil: null, lastSignInAt: now }).where(eq(users.id, account.id));
    const sessionToken = await createSession(tx, account, userAgent);
    await recordAudit(tx, {
      schoolId: account.schoolId,
      actorUserId: account.id,
      actorName: account.fullName,
      action: "auth.signed_in",
      summary: "Signed in",
      recordType: "session",
      recordLabel: describeDevice(userAgent),
    });
    return { ok: true as const, sessionToken, userId: account.id, schoolId: account.schoolId };
  });
}
