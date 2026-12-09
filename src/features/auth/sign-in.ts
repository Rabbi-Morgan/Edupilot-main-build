// Passwordless sign-in: one email with a link AND a 6-digit code (owner decision, S1).
// Either one signs the person in, once, within 10 minutes. The link opens a page with a
// Sign in button (S11, brief 15.2): only the press uses the link, so a mail scanner that opens
// links does not use it up.
//
// Parents (S11): parents never register. The first time a guardian's email asks for a link,
// a parent account is made at that school (Parent group), so the link can be sent.
//
// CROSS-SCHOOL ACCESS: before sign-in we only know an email address, which may belong to
// people at several schools. This file therefore uses the owner connection (no RLS) and
// always filters by the exact email, token hash or user id. Do not copy this pattern
// elsewhere; everything after sign-in goes through withSchool().
import { and, desc, eq, gt, inArray, isNull, lt, ne, sql } from "drizzle-orm";
import { getEnv } from "@/config/env";
import type { Db } from "@/db/client";
import { families, groups, guardians, pupils, schools, signInTokens, userGroups, users } from "@/db/schema";
import { recordAudit } from "@/features/audit/record";
import { sendEmail } from "@/features/email/send";
import { signInEmail } from "@/features/email/sign-in-email";
import { hashCode, randomCode, randomToken, sha256 } from "./crypto";
import { describeDevice } from "./device";
import { createSession } from "./sessions";

// Figma A02.1: "Links expire after 10 minutes."
export const LINK_MINUTES = 10;
// Wrong codes allowed per email before it is blocked.
export const MAX_CODE_ATTEMPTS = 5;
// At most this many sign-in emails per person per 10 minutes, so nobody can flood an inbox.
const MAX_EMAILS_PER_WINDOW = 3;

export function normaliseEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

// Sends a sign-in email to every active account with this address. Says nothing about
// whether the address exists, so the form cannot be used to find out who is on record.
export async function requestSignIn(db: Db, rawEmail: string): Promise<void> {
  const email = normaliseEmail(rawEmail);
  if (!isValidEmail(email)) return;
  await ensureParentAccounts(db, email);

  const accounts = await db
    .select({
      id: users.id,
      schoolId: users.schoolId,
      fullName: users.fullName,
      schoolName: schools.name,
    })
    .from(users)
    .innerJoin(schools, eq(schools.id, users.schoolId))
    .where(and(eq(users.email, email), ne(users.status, "disabled")));

  const windowStart = new Date(Date.now() - LINK_MINUTES * 60 * 1000);
  for (const account of accounts) {
    const [{ recent }] = await db
      .select({ recent: sql<number>`count(*)::int` })
      .from(signInTokens)
      .where(and(eq(signInTokens.userId, account.id), gt(signInTokens.createdAt, windowStart)));
    if (recent >= MAX_EMAILS_PER_WINDOW) continue;

    const link = randomToken();
    const code = randomCode();
    const id = crypto.randomUUID();
    await db.insert(signInTokens).values({
      id,
      schoolId: account.schoolId,
      userId: account.id,
      linkHash: sha256(link),
      codeHash: hashCode(id, code),
      expiresAt: new Date(Date.now() + LINK_MINUTES * 60 * 1000),
    });

    await sendEmail(
      signInEmail({
        to: email,
        name: account.fullName,
        schoolName: account.schoolName,
        link: `${getEnv().APP_URL}/auth/link?token=${link}`,
        code,
        minutesValid: LINK_MINUTES,
      }),
    );
  }
}

// For every school where a guardian of an active pupil has this email: make sure there is an
// account with the email in the Parent group. A staff member who is also a parent keeps their
// account and is added to Parent. A disabled account is left alone (the school turned it off).
export async function ensureParentAccounts(db: Db, email: string): Promise<void> {
  const found = await db
    .selectDistinct({ schoolId: guardians.schoolId, fullName: guardians.fullName })
    .from(guardians)
    .innerJoin(families, eq(families.id, guardians.familyId))
    .innerJoin(pupils, and(eq(pupils.familyId, families.id), eq(pupils.status, "active")))
    .where(sql`lower(${guardians.email}) = ${email}`);
  const schoolIds = [...new Set(found.map((f) => f.schoolId))];
  for (const schoolId of schoolIds) {
    await db.transaction(async (tx) => {
      const [parentGroup] = await tx
        .select({ id: groups.id })
        .from(groups)
        .where(and(eq(groups.schoolId, schoolId), eq(groups.key, "parent")));
      if (!parentGroup) return;
      let [account] = await tx
        .select({ id: users.id, status: users.status, fullName: users.fullName })
        .from(users)
        .where(and(eq(users.schoolId, schoolId), eq(users.email, email)));
      if (account?.status === "disabled") return;
      const created = !account;
      if (!account) {
        const fullName = found.find((f) => f.schoolId === schoolId)!.fullName;
        [account] = await tx.insert(users).values({ schoolId, email, fullName }).returning({ id: users.id, status: users.status, fullName: users.fullName });
      }
      const added = await tx
        .insert(userGroups)
        .values({ schoolId, userId: account.id, groupId: parentGroup.id })
        .onConflictDoNothing()
        .returning({ userId: userGroups.userId });
      if (added.length === 0) return;
      await recordAudit(tx, {
        schoolId,
        actorUserId: null,
        actorName: "System",
        action: created ? "parent.account_created" : "parent.group_added",
        summary: created ? `Made a parent account for ${account.fullName}` : `Added ${account.fullName} to Parent (guardian on record)`,
        recordType: "user",
        recordId: account.id,
        recordLabel: email,
      });
    });
  }
}

export type SignInResult =
  | { ok: true; sessionToken: string; userId: string; schoolId: string }
  | { ok: false; reason: "invalid" | "blocked" };

type TokenRow = typeof signInTokens.$inferSelect;

// Shared by link and code: marks the token used, opens a session, records the sign-in.
async function completeSignIn(db: Db, token: TokenRow, userAgent: string | null): Promise<SignInResult> {
  return db.transaction(async (tx) => {
    // Re-check "unused" inside the transaction so a link clicked twice at once works once.
    const used = await tx
      .update(signInTokens)
      .set({ usedAt: new Date() })
      .where(and(eq(signInTokens.id, token.id), isNull(signInTokens.usedAt)))
      .returning({ id: signInTokens.id });
    if (used.length === 0) return { ok: false, reason: "invalid" } as const;

    const [user] = await tx
      .update(users)
      .set({ status: "active", lastSignInAt: new Date() })
      .where(and(eq(users.id, token.userId), ne(users.status, "disabled")))
      .returning({ id: users.id, schoolId: users.schoolId, fullName: users.fullName });
    if (!user) return { ok: false, reason: "invalid" } as const;

    const sessionToken = await createSession(tx, user, userAgent);
    await recordAudit(tx, {
      schoolId: user.schoolId,
      actorUserId: user.id,
      actorName: user.fullName,
      action: "auth.signed_in",
      summary: "Signed in",
      recordType: "session",
      recordLabel: describeDevice(userAgent),
    });
    return { ok: true, sessionToken, userId: user.id, schoolId: user.schoolId } as const;
  });
}

function usable(now: Date) {
  return and(
    isNull(signInTokens.usedAt),
    gt(signInTokens.expiresAt, now),
    lt(signInTokens.failedAttempts, MAX_CODE_ATTEMPTS),
  );
}

export async function signInWithLink(db: Db, link: string, userAgent: string | null): Promise<SignInResult> {
  if (!link) return { ok: false, reason: "invalid" };
  const [token] = await db
    .select()
    .from(signInTokens)
    .where(and(eq(signInTokens.linkHash, sha256(link)), usable(new Date())))
    .limit(1);
  if (!token) return { ok: false, reason: "invalid" };
  return completeSignIn(db, token, userAgent);
}

export async function signInWithCode(
  db: Db,
  rawEmail: string,
  code: string,
  userAgent: string | null,
): Promise<SignInResult> {
  const email = normaliseEmail(rawEmail);
  const accountIds = (
    await db.select({ id: users.id }).from(users).where(eq(users.email, email))
  ).map((u) => u.id);
  if (accountIds.length === 0 || !/^\d{6}$/.test(code)) return { ok: false, reason: "invalid" };

  // Every still-usable token for this email (one per school the person belongs to).
  const tokens = await db
    .select()
    .from(signInTokens)
    .where(and(inArray(signInTokens.userId, accountIds), usable(new Date())))
    .orderBy(desc(signInTokens.createdAt));

  const match = tokens.find((t) => t.codeHash === hashCode(t.id, code));
  if (match) return completeSignIn(db, match, userAgent);

  if (tokens.length === 0) return { ok: false, reason: "invalid" };

  // Wrong code: count it against every open token for this email.
  const updated = await db
    .update(signInTokens)
    .set({ failedAttempts: sql`${signInTokens.failedAttempts} + 1` })
    .where(inArray(signInTokens.id, tokens.map((t) => t.id)))
    .returning({
      schoolId: signInTokens.schoolId,
      failedAttempts: signInTokens.failedAttempts,
    });

  const blocked = updated.filter((t) => t.failedAttempts >= MAX_CODE_ATTEMPTS);
  for (const t of blocked) {
    await recordAudit(db, {
      schoolId: t.schoolId,
      actorUserId: null,
      actorName: "Unknown",
      action: "auth.code_blocked",
      summary: `Sign-in code rejected ${MAX_CODE_ATTEMPTS} times`,
      recordType: "email",
      recordLabel: email,
      result: "blocked",
    });
  }
  return { ok: false, reason: blocked.length > 0 ? "blocked" : "invalid" };
}
