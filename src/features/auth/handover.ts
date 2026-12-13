// S26. Moving a sign-in from the shared address (app.edu-pilot.net) to the school's own.
//
// The sign-in cookie belongs to one address only, so a person who signs in at the shared address
// (an old bookmark) gets a session that is "parked": its cookie token is thrown away, and a
// one-time code is made instead. The browser is sent to <school>/handover?code=…, which spends the
// code and gives that address its own cookie. The code works once, for 2 minutes; only its hash
// is stored. A code never works at another school's address (withSchool + row-level security).
import { and, eq, gt, isNull } from "drizzle-orm";
import type { Db } from "@/db/client";
import { schools, sessions } from "@/db/schema";
import { withSchool } from "@/db/tenant";
import { schoolOrigin } from "@/features/school-address/server";
import { randomToken, sha256 } from "./crypto";
import { SESSION_DAYS } from "./sessions";

export const HANDOVER_MINUTES = 2;
const DAY_MS = 24 * 60 * 60 * 1000;

// CROSS-SCHOOL ACCESS: at the shared address we do not know the school until the session is
// found; this matches one exact token hash on the owner connection.
export async function parkSession(db: Db, sessionToken: string, now = new Date()): Promise<{ code: string; slug: string } | null> {
  const code = randomToken();
  const [parked] = await db
    .update(sessions)
    .set({
      // The old token stops working at once: only the code can bring the session back.
      tokenHash: sha256(randomToken()),
      handoverHash: sha256(code),
      expiresAt: new Date(now.getTime() + HANDOVER_MINUTES * 60_000),
    })
    .where(and(eq(sessions.tokenHash, sha256(sessionToken)), isNull(sessions.revokedAt), gt(sessions.expiresAt, now)))
    .returning({ schoolId: sessions.schoolId });
  if (!parked) return null;
  const [school] = await db.select({ slug: schools.slug }).from(schools).where(eq(schools.id, parked.schoolId));
  return school ? { code, slug: school.slug } : null;
}

// At the school's address: the code becomes a normal 30-day session with a new cookie token.
// Null when the code is wrong, used, expired, or for another school.
export async function spendHandover(schoolId: string, code: string, db: Db, now = new Date()): Promise<string | null> {
  if (!code) return null;
  const token = randomToken();
  return withSchool(
    schoolId,
    async (tx) => {
      const [session] = await tx
        .update(sessions)
        .set({ tokenHash: sha256(token), handoverHash: null, lastSeenAt: now, expiresAt: new Date(now.getTime() + SESSION_DAYS * DAY_MS) })
        .where(and(eq(sessions.handoverHash, sha256(code)), isNull(sessions.revokedAt), gt(sessions.expiresAt, now)))
        .returning({ id: sessions.id });
      return session ? token : null;
    },
    db,
  );
}

// Where the browser goes with the code: the school's address, then `next` there.
export function handoverUrl(parked: { code: string; slug: string }, next: string): string {
  return `${schoolOrigin(parked.slug)}/handover?code=${parked.code}&next=${encodeURIComponent(next)}`;
}
