// Platform owner accounts: sign in, sessions, the "choose your password" link.
//
// CENTRAL PLATFORM DATA: the platform_* tables have no school_id (src/db/schema/platform.ts), so
// this file uses the owner connection directly, never withSchool(). Owners are separate from
// school accounts: own table, own sessions, own cookie (session.ts), so no school account can
// ever open the console.
import { and, eq, gt, isNotNull, isNull } from "drizzle-orm";
import { getDb, type Db, type DbOrTx } from "@/db/client";
import { platformOwners, platformSessions, platformTokens, type ConsoleRole } from "@/db/schema";
import { randomToken, sha256 } from "@/features/auth/crypto";
import { isValidEmail, normaliseEmail } from "@/features/auth/identifiers";
import { hashPassword, passwordProblem, verifyAgainstNothing, verifyPassword } from "@/features/auth/password";
import { InputError } from "@/lib/input-error";
import { recordPlatformAudit } from "./audit";

// Shorter than the school app's sessions: the console can change every school.
export const OWNER_SESSION_HOURS = 12;
// The link printed by `npm run console:owner`.
export const PASSWORD_LINK_HOURS = 24;
export const MAX_FAILED = 5;
export const LOCK_MINUTES = 15;
// After the password, the second step (authenticator code) must be done within this time.
export const SECOND_STEP_MINUTES = 10;

const MINUTE = 60_000;

// Someone signed in to the console: an owner, or Support (view only, checked on the server).
export type Owner = { id: string; fullName: string; email: string; role: ConsoleRole };

// Every service function that changes something starts with this. Support views and
// acknowledges only (plan S19); hiding the buttons is not the protection, this is.
export function assertOwnerRole(owner: Owner): void {
  if (owner.role !== "owner") throw new InputError("Your Support account can view the console but not change anything.");
}

// Step one: the password. Returns a token for a half-open session, or throws InputError with the
// message to show.
export async function signInOwner(input: { email: string; password: string }, now = new Date(), db: Db = getDb()): Promise<string> {
  const email = normaliseEmail(input.email);
  const wrong = new InputError("That email and password do not match.");
  const [owner] = await db.select().from(platformOwners).where(eq(platformOwners.email, email)).limit(1);
  if (!owner || !owner.passwordHash) {
    // The same work as a real check, so the reply time does not reveal who is an owner.
    await verifyAgainstNothing(input.password);
    throw wrong;
  }
  if (owner.lockedUntil && owner.lockedUntil > now) {
    throw new InputError(`Too many wrong passwords. Try again after ${LOCK_MINUTES} minutes.`);
  }
  if (!(await verifyPassword(input.password, owner.passwordHash))) {
    const failed = owner.failedAttempts + 1;
    await db.transaction(async (tx) => {
      if (failed >= MAX_FAILED) {
        await tx
          .update(platformOwners)
          .set({ failedAttempts: 0, lockedUntil: new Date(now.getTime() + LOCK_MINUTES * MINUTE) })
          .where(eq(platformOwners.id, owner.id));
        await recordPlatformAudit(tx, {
          owner: { id: owner.id, fullName: owner.fullName },
          action: "owner.locked",
          summary: `Locked for ${LOCK_MINUTES} minutes after ${MAX_FAILED} wrong passwords`,
        });
      } else {
        await tx.update(platformOwners).set({ failedAttempts: failed }).where(eq(platformOwners.id, owner.id));
        // S25 Figma P05 "Failed sign-in" (Blocked).
        await recordPlatformAudit(tx, { owner: { id: owner.id, fullName: owner.fullName }, action: "owner.sign_in_failed", summary: "Failed sign-in, wrong password" });
      }
    });
    throw wrong;
  }
  // The password is right: a half-open session that only reaches the two-step page
  // (two-step.ts records the sign-in once the code is accepted).
  return db.transaction(async (tx) => {
    await tx.update(platformOwners).set({ failedAttempts: 0, lockedUntil: null }).where(eq(platformOwners.id, owner.id));
    return createOwnerSession(tx, owner.id, now, SECOND_STEP_MINUTES);
  });
}

async function createOwnerSession(db: DbOrTx, ownerId: string, now: Date, minutes: number): Promise<string> {
  const token = randomToken();
  await db.insert(platformSessions).values({ ownerId, tokenHash: sha256(token), expiresAt: new Date(now.getTime() + minutes * MINUTE) });
  return token;
}

// Step two passed: the session opens the console for OWNER_SESSION_HOURS.
export async function verifyOwnerSession(db: DbOrTx, sessionId: string, now: Date): Promise<void> {
  await db
    .update(platformSessions)
    .set({ verifiedAt: now, expiresAt: new Date(now.getTime() + OWNER_SESSION_HOURS * 60 * MINUTE) })
    .where(eq(platformSessions.id, sessionId));
}

// A fully signed-in console session (password and authenticator code).
export async function findOwner(token: string | undefined, db: Db = getDb()): Promise<Owner | null> {
  if (!token) return null;
  const [row] = await db
    .select({ id: platformOwners.id, fullName: platformOwners.fullName, email: platformOwners.email, role: platformOwners.role })
    .from(platformSessions)
    .innerJoin(platformOwners, eq(platformOwners.id, platformSessions.ownerId))
    .where(and(eq(platformSessions.tokenHash, sha256(token)), gt(platformSessions.expiresAt, new Date()), isNotNull(platformSessions.verifiedAt)))
    .limit(1);
  return row ?? null;
}

export type PendingOwner = Owner & { sessionId: string; twoStepOn: boolean };

// A half-open session (password done, code not yet): only the two-step page uses this.
export async function findPendingOwner(token: string | undefined, db: Db = getDb()): Promise<PendingOwner | null> {
  if (!token) return null;
  const [row] = await db
    .select({
      sessionId: platformSessions.id,
      id: platformOwners.id,
      fullName: platformOwners.fullName,
      email: platformOwners.email,
      role: platformOwners.role,
      totpEnabledAt: platformOwners.totpEnabledAt,
    })
    .from(platformSessions)
    .innerJoin(platformOwners, eq(platformOwners.id, platformSessions.ownerId))
    .where(and(eq(platformSessions.tokenHash, sha256(token)), gt(platformSessions.expiresAt, new Date()), isNull(platformSessions.verifiedAt)))
    .limit(1);
  if (!row) return null;
  const { totpEnabledAt, ...rest } = row;
  return { ...rest, twoStepOn: totpEnabledAt !== null };
}

export async function endOwnerSession(token: string | undefined, db: Db = getDb()): Promise<void> {
  if (!token) return;
  await db.delete(platformSessions).where(eq(platformSessions.tokenHash, sha256(token)));
}

// Is this "choose your password" link still usable? For the page, which only shows the form.
export async function passwordLinkOpen(token: string, now = new Date(), db: Db = getDb()): Promise<boolean> {
  if (!token) return false;
  const [row] = await db
    .select({ id: platformTokens.id })
    .from(platformTokens)
    .where(and(eq(platformTokens.tokenHash, sha256(token)), isNull(platformTokens.usedAt), gt(platformTokens.expiresAt, now)))
    .limit(1);
  return Boolean(row);
}

// The button on /console/password: sets the password, uses the link once, signs out every other
// device and signs the owner in here.
export async function setOwnerPassword(token: string, password: string, confirm: string, now = new Date(), db: Db = getDb()): Promise<string> {
  const problem = passwordProblem(password);
  if (problem) throw new InputError(problem);
  if (password !== confirm) throw new InputError("The two passwords are not the same.");
  const hash = await hashPassword(password);
  return db.transaction(async (tx) => {
    // The update is the check, so two presses at the same moment cannot both succeed.
    const [used] = await tx
      .update(platformTokens)
      .set({ usedAt: now })
      .where(and(eq(platformTokens.tokenHash, sha256(token)), isNull(platformTokens.usedAt), gt(platformTokens.expiresAt, now)))
      .returning({ ownerId: platformTokens.ownerId });
    if (!used) throw new InputError("This link has expired or was already used. Run npm run console:owner again for a new one.");
    const [owner] = await tx
      .update(platformOwners)
      .set({ passwordHash: hash, failedAttempts: 0, lockedUntil: null })
      .where(eq(platformOwners.id, used.ownerId))
      .returning({ id: platformOwners.id, fullName: platformOwners.fullName });
    await tx.delete(platformSessions).where(eq(platformSessions.ownerId, owner.id));
    await recordPlatformAudit(tx, { owner, action: "owner.password_set", summary: "Chose a password with a one-time link" });
    // Half-open: the two-step page comes next (and sets up the authenticator the first time).
    return createOwnerSession(tx, owner.id, now, SECOND_STEP_MINUTES);
  });
}

// Used by tests (the command line tool scripts/create-console-owner.mjs does the same in SQL):
// makes an owner and returns a one-time link token to choose a password.
export async function makeOwner(
  fullName: string,
  rawEmail: string,
  db: Db = getDb(),
  now = new Date(),
  role: ConsoleRole = "owner",
): Promise<{ ownerId: string; token: string }> {
  const email = normaliseEmail(rawEmail);
  if (!isValidEmail(email)) throw new InputError("Enter a valid email address.");
  return db.transaction(async (tx) => {
    const [owner] = await tx
      .insert(platformOwners)
      .values({ fullName, email, role })
      .onConflictDoUpdate({ target: platformOwners.email, set: { fullName, role } })
      .returning({ id: platformOwners.id });
    const token = randomToken();
    await tx.insert(platformTokens).values({ ownerId: owner.id, tokenHash: sha256(token), expiresAt: new Date(now.getTime() + PASSWORD_LINK_HOURS * 60 * MINUTE) });
    return { ownerId: owner.id, token };
  });
}
