// "Your sessions" (Figma A02.5): a person's own signed-in devices. No permission needed:
// everyone may see and end their own sessions, and only their own.
import { and, desc, eq, gt, isNull, ne } from "drizzle-orm";
import { getDb, type Db } from "@/db/client";
import { sessions } from "@/db/schema";
import { withSchool } from "@/db/tenant";
import { recordAudit } from "@/features/audit/record";
import type { Actor } from "@/features/permissions/actor";

export type MySession = {
  id: string;
  device: string;
  createdAt: Date;
  lastSeenAt: Date;
  current: boolean;
};

export async function listMySessions(actor: Actor, db: Db = getDb()): Promise<MySession[]> {
  return withSchool(
    actor.schoolId,
    async (tx) => {
      const rows = await tx
        .select({
          id: sessions.id,
          device: sessions.device,
          createdAt: sessions.createdAt,
          lastSeenAt: sessions.lastSeenAt,
        })
        .from(sessions)
        .where(
          and(
            eq(sessions.userId, actor.userId),
            isNull(sessions.revokedAt),
            gt(sessions.expiresAt, new Date()),
          ),
        )
        .orderBy(desc(sessions.lastSeenAt));
      return rows.map((r) => ({ ...r, current: r.id === actor.sessionId }));
    },
    db,
  );
}

async function revoke(actor: Actor, onlyThis: string | null, db: Db) {
  await withSchool(
    actor.schoolId,
    async (tx) => {
      const ended = await tx
        .update(sessions)
        .set({ revokedAt: new Date() })
        .where(
          and(
            // Only the actor's own sessions, never someone else's.
            eq(sessions.userId, actor.userId),
            isNull(sessions.revokedAt),
            onlyThis ? eq(sessions.id, onlyThis) : ne(sessions.id, actor.sessionId),
          ),
        )
        .returning({ device: sessions.device });
      if (ended.length === 0) return;
      await recordAudit(tx, {
        schoolId: actor.schoolId,
        actorUserId: actor.userId,
        actorName: actor.fullName,
        action: "auth.signed_out",
        summary: onlyThis ? "Signed out a device" : "Signed out everywhere else",
        recordType: "session",
        recordLabel: ended.map((e) => e.device).join(", "),
      });
    },
    db,
  );
}

export function revokeMySession(actor: Actor, sessionId: string, db: Db = getDb()) {
  return revoke(actor, sessionId, db);
}

export function revokeMyOtherSessions(actor: Actor, db: Db = getDb()) {
  return revoke(actor, null, db);
}
