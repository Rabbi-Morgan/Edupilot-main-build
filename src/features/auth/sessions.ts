// Signed-in devices. The cookie holds a random token; the database holds its hash.
//
// CROSS-SCHOOL ACCESS: finding a session by its cookie happens before we know which
// school the visitor belongs to, so findSession() uses the owner connection (no RLS).
// It only ever matches one exact token hash. Everything after that uses withSchool().
import { and, eq, gt, isNull, ne } from "drizzle-orm";
import type { Db, DbOrTx } from "@/db/client";
import { schools, sessions, users } from "@/db/schema";
import { randomToken, sha256 } from "./crypto";
import { featuresOf, type SchoolState } from "@/features/school-features/rules";
import { describeDevice } from "./device";

// Figma A02.5: "Sessions end after 30 days without use".
export const SESSION_DAYS = 30;
const DAY_MS = 24 * 60 * 60 * 1000;
// Updating last_seen on every request would mean a write per page view; once an hour is enough.
const TOUCH_AFTER_MS = 60 * 60 * 1000;

export async function createSession(
  db: DbOrTx,
  user: { id: string; schoolId: string },
  userAgent: string | null,
): Promise<string> {
  const token = randomToken();
  await db.insert(sessions).values({
    schoolId: user.schoolId,
    userId: user.id,
    tokenHash: sha256(token),
    device: describeDevice(userAgent),
    expiresAt: new Date(Date.now() + SESSION_DAYS * DAY_MS),
  });
  return token;
}

export type SessionInfo = {
  sessionId: string;
  userId: string;
  schoolId: string;
  fullName: string;
  email: string;
  schoolName: string;
  // S26: the school's web address, so a cookie only counts at its own school's address.
  schoolSlug: string;
  // Read in the same query as the session (one database trip per page): status and feature switches.
  school: SchoolState;
};

export async function findSession(db: Db, token: string): Promise<SessionInfo | null> {
  if (!token) return null;
  const now = new Date();
  const [row] = await db
    .select({
      sessionId: sessions.id,
      lastSeenAt: sessions.lastSeenAt,
      userId: users.id,
      schoolId: users.schoolId,
      fullName: users.fullName,
      email: users.email,
      schoolName: schools.name,
      schoolSlug: schools.slug,
      status: schools.status,
      graceEndsOn: schools.graceEndsOn,
      featureGate: schools.featureGate,
      featureFees: schools.featureFees,
      featurePayroll: schools.featurePayroll,
      featureIdCards: schools.featureIdCards,
      featureLandscapeCards: schools.featureLandscapeCards,
      featureSms: schools.featureSms,
      featureParentPortal: schools.featureParentPortal,
    })
    .from(sessions)
    .innerJoin(users, eq(users.id, sessions.userId))
    .innerJoin(schools, eq(schools.id, sessions.schoolId))
    .where(
      and(
        eq(sessions.tokenHash, sha256(token)),
        isNull(sessions.revokedAt),
        gt(sessions.expiresAt, now),
        // A disabled person is signed out everywhere at once.
        ne(users.status, "disabled"),
      ),
    )
    .limit(1);
  if (!row) return null;

  if (now.getTime() - row.lastSeenAt.getTime() > TOUCH_AFTER_MS) {
    await db
      .update(sessions)
      .set({ lastSeenAt: now, expiresAt: new Date(now.getTime() + SESSION_DAYS * DAY_MS) })
      .where(eq(sessions.id, row.sessionId));
  }

  return {
    sessionId: row.sessionId,
    userId: row.userId,
    schoolId: row.schoolId,
    fullName: row.fullName,
    email: row.email,
    schoolName: row.schoolName,
    schoolSlug: row.schoolSlug,
    school: { status: row.status, graceEndsOn: row.graceEndsOn, features: featuresOf(row) },
  };
}
