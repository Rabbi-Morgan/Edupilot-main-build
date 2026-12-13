// Change your own password while signed in (Account → Password).
//
// CROSS-SCHOOL ACCESS (credentials only): user_passwords has no grant for the app's role, so
// this reads and writes it on the owner connection, filtered by the signed-in person's own id.
// The audit record and the session change are for the same person and school.
import { and, eq, isNull, ne } from "drizzle-orm";
import { getDb, type Db } from "@/db/client";
import { sessions, userPasswords, users } from "@/db/schema";
import { recordAudit } from "@/features/audit/record";
import type { Actor } from "@/features/permissions/actor";
import { InputError } from "@/lib/input-error";
import { hashPassword, passwordProblem, verifyPassword } from "./password";

export async function changeMyPassword(
  actor: Actor,
  input: { current: string; next: string; confirm: string },
  db: Db = getDb(),
  now = new Date(),
): Promise<{ otherSessionsEnded: number }> {
  const [me] = await db
    .select({ hash: userPasswords.hash, username: users.username, email: users.email })
    .from(users)
    .leftJoin(userPasswords, eq(userPasswords.userId, users.id))
    .where(and(eq(users.id, actor.userId), eq(users.schoolId, actor.schoolId)));
  if (!me?.hash || !(await verifyPassword(input.current, me.hash))) throw new InputError("Your current password is not right.");
  const problem = passwordProblem(input.next, me);
  if (problem) throw new InputError(problem);
  if (input.next !== input.confirm) throw new InputError("The two new passwords are not the same.");
  if (input.next === input.current) throw new InputError("Choose a password you have not used here before.");
  const hash = await hashPassword(input.next);

  return db.transaction(async (tx) => {
    await tx.update(userPasswords).set({ hash, changedAt: now }).where(eq(userPasswords.userId, actor.userId));
    // Brief: changing a password signs out all other sessions. This device stays signed in.
    const ended = await tx
      .update(sessions)
      .set({ revokedAt: now })
      .where(and(eq(sessions.userId, actor.userId), isNull(sessions.revokedAt), ne(sessions.id, actor.sessionId)))
      .returning({ id: sessions.id });
    await recordAudit(tx, {
      schoolId: actor.schoolId,
      actorUserId: actor.userId,
      actorName: actor.fullName,
      action: "auth.password_changed",
      summary: ended.length ? `Changed the password; signed out ${ended.length} other device${ended.length === 1 ? "" : "s"}` : "Changed the password",
      recordType: "user",
      recordId: actor.userId,
      recordLabel: actor.fullName,
    });
    return { otherSessionsEnded: ended.length };
  });
}
