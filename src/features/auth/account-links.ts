// Invitation and password-reset links.
//
// - An invitation (sent by the Administrator) works for 30 days; a reset (asked for on the
//   "Forgot password" page) for 1 hour. Each works once.
// - Opening the link (a GET) only SHOWS the "Set your password" page. The link is used up only
//   when the person presses the button with a valid password, so a mail scanner that opens links
//   cannot burn it, and a too-short password does not burn it either.
// - Sending a new link of the same kind cancels the older ones (revoked_at).
// - Tokens are 32 random bytes; only their SHA-256 hash is stored.
//
// CROSS-SCHOOL ACCESS: the public pages know only the token, so findOpenLink, usePasswordLink
// and requestPasswordReset use the owner connection, always filtered by the exact token hash or
// user id. createAccountLink runs inside the caller's transaction (withSchool for the
// Administrator, the owner connection for a reset).
import { and, eq, gt, isNull, ne } from "drizzle-orm";
import type { Db, DbOrTx } from "@/db/client";
import { accountLinks, schools, sessions, userPasswords, users } from "@/db/schema";
import { recordAudit } from "@/features/audit/record";
import { invitationEmail, resetEmail } from "@/features/email/account-emails";
import { sendEmail } from "@/features/email/send";
import { schoolOrigin } from "@/features/school-address/server";
import { InputError } from "@/lib/input-error";
import { randomToken, sha256 } from "./crypto";
import { hashPassword, passwordProblem } from "./password";
import { accountsFor, completeSignIn, type SignInResult } from "./sign-in";

export const INVITATION_DAYS = 30;
export const RESET_MINUTES = 60;
export type LinkKind = "invitation" | "reset";

const lifetimeMs = (kind: LinkKind) => (kind === "invitation" ? INVITATION_DAYS * 24 * 60 : RESET_MINUTES) * 60_000;
const pathFor = (kind: LinkKind) => (kind === "invitation" ? "/invite" : "/reset-password");

// S26: the link opens at the person's school's own address.
export function linkUrl(kind: LinkKind, token: string, schoolSlug: string): string {
  return `${schoolOrigin(schoolSlug)}${pathFor(kind)}?token=${token}`;
}

// Makes a new link and cancels the person's older unused links of the same kind.
export async function createAccountLink(
  tx: DbOrTx,
  input: { schoolId: string; userId: string; kind: LinkKind; createdBy: string | null },
  now = new Date(),
): Promise<string> {
  await tx
    .update(accountLinks)
    .set({ revokedAt: now })
    .where(and(eq(accountLinks.userId, input.userId), eq(accountLinks.kind, input.kind), isNull(accountLinks.usedAt), isNull(accountLinks.revokedAt)));
  const token = randomToken();
  await tx.insert(accountLinks).values({
    schoolId: input.schoolId,
    userId: input.userId,
    kind: input.kind,
    tokenHash: sha256(token),
    expiresAt: new Date(now.getTime() + lifetimeMs(input.kind)),
    createdBy: input.createdBy,
  });
  return token;
}

export async function sendInvitationEmail(person: { email: string; fullName: string; username: string; schoolName: string; schoolSlug: string }, token: string) {
  await sendEmail(
    invitationEmail({ to: person.email, name: person.fullName, schoolName: person.schoolName, username: person.username, link: linkUrl("invitation", token, person.schoolSlug), days: INVITATION_DAYS }),
  );
}

export type OpenLink = { linkId: string; userId: string; schoolId: string; fullName: string; username: string; email: string; schoolName: string; schoolSlug: string };

// A link that can still be used: right kind, not used, not replaced, not expired, and the
// account in the right state (an invitation is for someone without a password yet; a reset for
// someone who has one).
export async function findOpenLink(db: Db, token: string, kind: LinkKind, now = new Date()): Promise<OpenLink | null> {
  if (!token) return null;
  const [row] = await db
    .select({
      linkId: accountLinks.id,
      userId: users.id,
      schoolId: users.schoolId,
      fullName: users.fullName,
      username: users.username,
      email: users.email,
      schoolName: schools.name,
      schoolSlug: schools.slug,
    })
    .from(accountLinks)
    .innerJoin(users, eq(users.id, accountLinks.userId))
    .innerJoin(schools, eq(schools.id, users.schoolId))
    .where(
      and(
        eq(accountLinks.tokenHash, sha256(token)),
        eq(accountLinks.kind, kind),
        isNull(accountLinks.usedAt),
        isNull(accountLinks.revokedAt),
        gt(accountLinks.expiresAt, now),
        kind === "invitation" ? eq(users.status, "invited") : eq(users.status, "active"),
        // No links work at a school the platform owner suspended.
        ne(schools.status, "suspended"),
      ),
    )
    .limit(1);
  return row ?? null;
}

// The button on the invitation or reset page: checks the password, uses the link once, saves
// the password, signs the person out everywhere else and signs them in here.
export async function spendPasswordLink(
  db: Db,
  input: { token: string; kind: LinkKind; password: string; confirm: string },
  userAgent: string | null,
  now = new Date(),
): Promise<SignInResult> {
  const link = await findOpenLink(db, input.token, input.kind, now);
  if (!link) return { ok: false, reason: "invalid" };
  const problem = passwordProblem(input.password, link);
  if (problem) throw new InputError(problem);
  if (input.password !== input.confirm) throw new InputError("The two passwords are not the same.");
  // Hashing takes a moment, so it happens before the transaction opens.
  const hash = await hashPassword(input.password);

  const done = await db.transaction(async (tx) => {
    // "Not used yet" is checked again here, so two presses at once work only once.
    const used = await tx
      .update(accountLinks)
      .set({ usedAt: now })
      .where(and(eq(accountLinks.id, link.linkId), isNull(accountLinks.usedAt), isNull(accountLinks.revokedAt)))
      .returning({ id: accountLinks.id });
    if (used.length === 0) return false;

    await tx
      .insert(userPasswords)
      .values({ userId: link.userId, schoolId: link.schoolId, hash, changedAt: now })
      .onConflictDoUpdate({ target: userPasswords.userId, set: { hash, changedAt: now } });
    await tx.update(users).set({ status: "active" }).where(and(eq(users.id, link.userId), ne(users.status, "disabled")));
    // A school added in the Platform Console is "onboarding" until its first person (the
    // Administrator invited there) sets a password.
    if (input.kind === "invitation") {
      await tx.update(schools).set({ status: "active" }).where(and(eq(schools.id, link.schoolId), eq(schools.status, "onboarding")));
    }
    // A new password ends every other signed-in device, and cancels any other open link.
    await tx.update(sessions).set({ revokedAt: now }).where(and(eq(sessions.userId, link.userId), isNull(sessions.revokedAt)));
    await tx
      .update(accountLinks)
      .set({ revokedAt: now })
      .where(and(eq(accountLinks.userId, link.userId), isNull(accountLinks.usedAt), isNull(accountLinks.revokedAt)));
    await recordAudit(tx, {
      schoolId: link.schoolId,
      actorUserId: link.userId,
      actorName: link.fullName,
      action: input.kind === "invitation" ? "auth.invitation_accepted" : "auth.password_reset",
      summary: input.kind === "invitation" ? "Accepted the invitation and set a password" : "Reset the password with an emailed link",
      recordType: "user",
      recordId: link.userId,
      recordLabel: link.fullName,
    });
    return true;
  });
  if (!done) return { ok: false, reason: "invalid" };
  return completeSignIn(db, { id: link.userId, schoolId: link.schoolId, fullName: link.fullName }, userAgent, now);
}

// "Forgot password": emails a reset link to each account the identifier means that has a
// password. Says nothing either way: the page looks the same whether or not anyone matched.
// People still waiting for an invitation get nothing here; the Administrator resends theirs.
export async function requestPasswordReset(db: Db, identifier: string, now = new Date()): Promise<void> {
  const accounts = (await accountsFor(db, identifier)).filter((a) => a.status === "active" && a.hash);
  for (const account of accounts) {
    const token = await createAccountLink(db, { schoolId: account.schoolId, userId: account.id, kind: "reset", createdBy: null }, now);
    await sendEmail(
      resetEmail({ to: account.email, name: account.fullName, schoolName: account.schoolName, username: account.username, link: linkUrl("reset", token, account.schoolSlug), minutes: RESET_MINUTES }),
    );
  }
}
