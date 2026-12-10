// Practice accounts: sign up, sign in, sessions, password reset.
//
// CENTRAL PRACTICE DATA: practice tables have no school_id (src/db/schema/practice.ts), so
// this file uses the owner connection directly, never withSchool().
import { and, eq, gt, isNull, sql } from "drizzle-orm";
import { getDb, type Db } from "@/db/client";
import { practiceAccounts, practiceSessions, practiceTokens, type PracticeAccount, type PracticeTokenKind } from "@/db/schema";
import { randomToken, sha256 } from "@/features/auth/crypto";
import { isValidEmail, normaliseEmail } from "@/features/auth/identifiers";
import { InputError } from "@/lib/input-error";
import { hashPassword, passwordProblem, verifyPassword } from "./password";

export const PRACTICE_SESSION_DAYS = 30;
export const RESET_MINUTES = 30;
// The parent portal's link (Figma A17.3: "Link valid for 5 min", single use).
export const LINK_MINUTES = 5;
// After this many wrong passwords in a row the account waits LOCK_MINUTES.
export const MAX_FAILED = 5;
export const LOCK_MINUTES = 15;

const MINUTE = 60 * 1000;

export type PracticeUser = Pick<PracticeAccount, "id" | "role" | "fullName" | "email" | "schoolId" | "className" | "formatId">;

// Outside pupils create their own account (free).
export async function signUp(input: { fullName: string; email: string; password: string }, db: Db = getDb()): Promise<string> {
  const fullName = input.fullName.trim();
  const email = normaliseEmail(input.email);
  if (fullName.length < 2) throw new InputError("Enter your full name.");
  if (!isValidEmail(email)) throw new InputError("Enter a valid email address.");
  const problem = passwordProblem(input.password);
  if (problem) throw new InputError(problem);

  const [taken] = await db.select({ id: practiceAccounts.id }).from(practiceAccounts).where(eq(practiceAccounts.email, email)).limit(1);
  if (taken) throw new InputError("An account with this email already exists. Sign in instead.");

  const [account] = await db
    .insert(practiceAccounts)
    .values({ fullName, email, passwordHash: await hashPassword(input.password) })
    .returning({ id: practiceAccounts.id });
  return createPracticeSession(db, account.id);
}

// Returns a session token, or throws InputError with the message to show.
export async function signIn(input: { email: string; password: string }, now = new Date(), db: Db = getDb()): Promise<string> {
  const email = normaliseEmail(input.email);
  const wrong = new InputError("That email and password do not match.");
  const [account] = await db.select().from(practiceAccounts).where(eq(practiceAccounts.email, email)).limit(1);
  if (!account) {
    // Do the same work as a real check, so the reply time does not reveal who has an account.
    await verifyPassword(input.password, "00:00");
    throw wrong;
  }
  if (account.lockedUntil && account.lockedUntil > now) {
    throw new InputError(`Too many wrong passwords. Try again after ${LOCK_MINUTES} minutes, or reset your password.`);
  }
  if (!(await verifyPassword(input.password, account.passwordHash))) {
    const failed = account.failedAttempts + 1;
    await db
      .update(practiceAccounts)
      .set(failed >= MAX_FAILED ? { failedAttempts: 0, lockedUntil: new Date(now.getTime() + LOCK_MINUTES * MINUTE) } : { failedAttempts: failed })
      .where(eq(practiceAccounts.id, account.id));
    throw wrong;
  }
  await db.update(practiceAccounts).set({ failedAttempts: 0, lockedUntil: null }).where(eq(practiceAccounts.id, account.id));
  return createPracticeSession(db, account.id, now);
}

export async function createPracticeSession(db: Db, accountId: string, now = new Date()): Promise<string> {
  const token = randomToken();
  await db.insert(practiceSessions).values({
    accountId,
    tokenHash: sha256(token),
    expiresAt: new Date(now.getTime() + PRACTICE_SESSION_DAYS * 24 * 60 * MINUTE),
  });
  return token;
}

export async function findPracticeUser(token: string | undefined, db: Db = getDb()): Promise<PracticeUser | null> {
  if (!token) return null;
  const [row] = await db
    .select({
      id: practiceAccounts.id,
      role: practiceAccounts.role,
      fullName: practiceAccounts.fullName,
      email: practiceAccounts.email,
      schoolId: practiceAccounts.schoolId,
      className: practiceAccounts.className,
      formatId: practiceAccounts.formatId,
    })
    .from(practiceSessions)
    .innerJoin(practiceAccounts, eq(practiceAccounts.id, practiceSessions.accountId))
    .where(and(eq(practiceSessions.tokenHash, sha256(token)), gt(practiceSessions.expiresAt, new Date())))
    .limit(1);
  return row ?? null;
}

export async function endPracticeSession(token: string | undefined, db: Db = getDb()): Promise<void> {
  if (!token) return;
  await db.delete(practiceSessions).where(eq(practiceSessions.tokenHash, sha256(token)));
}

// A one-time token for a reset link or the parent portal's link. Returns the raw token.
export async function createToken(db: Db, accountId: string, kind: PracticeTokenKind, minutes: number, now = new Date()): Promise<string> {
  const token = randomToken();
  await db.insert(practiceTokens).values({ accountId, kind, tokenHash: sha256(token), expiresAt: new Date(now.getTime() + minutes * MINUTE) });
  return token;
}

// Uses up a token: returns its account id, or null when it is unknown, used or expired.
// The update is the check, so two clicks at the same moment cannot both succeed.
export async function spendToken(db: Db, token: string, kind: PracticeTokenKind, now = new Date()): Promise<string | null> {
  if (!token) return null;
  const [row] = await db
    .update(practiceTokens)
    .set({ usedAt: now })
    .where(and(eq(practiceTokens.tokenHash, sha256(token)), eq(practiceTokens.kind, kind), isNull(practiceTokens.usedAt), gt(practiceTokens.expiresAt, now)))
    .returning({ accountId: practiceTokens.accountId });
  return row?.accountId ?? null;
}

// "Forgot it?": emails a reset link when the account exists. Says nothing either way, so the
// page cannot be used to find out who has an account. Returns the link for the caller to send.
export async function requestReset(rawEmail: string, db: Db = getDb()): Promise<{ to: string; name: string; token: string } | null> {
  const email = normaliseEmail(rawEmail);
  if (!isValidEmail(email)) return null;
  const [account] = await db.select().from(practiceAccounts).where(eq(practiceAccounts.email, email)).limit(1);
  if (!account) return null;
  return { to: email, name: account.fullName, token: await createToken(db, account.id, "reset", RESET_MINUTES) };
}

// Sets a new password from a reset link and signs the person in on this device.
export async function resetPassword(token: string, password: string, db: Db = getDb()): Promise<string> {
  const problem = passwordProblem(password);
  if (problem) throw new InputError(problem);
  const accountId = await spendToken(db, token, "reset");
  if (!accountId) throw new InputError("This reset link has expired or was already used. Ask for a new one.");
  await db
    .update(practiceAccounts)
    .set({ passwordHash: await hashPassword(password), failedAttempts: 0, lockedUntil: null })
    .where(eq(practiceAccounts.id, accountId));
  // Signed-in devices that may belong to whoever knew the old password are signed out.
  await db.delete(practiceSessions).where(eq(practiceSessions.accountId, accountId));
  return createPracticeSession(db, accountId);
}

// The exam a learner prepares for (Figma Q02 subtitle).
export async function chooseFormat(user: PracticeUser, formatId: string, db: Db = getDb()): Promise<void> {
  await db.update(practiceAccounts).set({ formatId }).where(eq(practiceAccounts.id, user.id));
}

// Used by `npm run practice:editor` and tests: makes (or promotes) a practice team editor.
export async function makeEditor(fullName: string, rawEmail: string, db: Db = getDb()): Promise<string> {
  const email = normaliseEmail(rawEmail);
  if (!isValidEmail(email)) throw new InputError("Enter a valid email address.");
  const [row] = await db
    .insert(practiceAccounts)
    .values({ fullName, email, role: "editor" })
    .onConflictDoUpdate({ target: practiceAccounts.email, targetWhere: sql`${practiceAccounts.email} is not null`, set: { role: "editor" } })
    .returning({ id: practiceAccounts.id });
  return row.id;
}
