// S24 Support access, school side (Figma P03 "An Administrator must grant it"): the school's
// Administrator (users.manage) sees Edupilot support's requests, grants or declines them, ends
// an open grant, and reads every page support opened. Tenant data, inside withSchool.
import { desc, eq } from "drizzle-orm";
import { getDb, type Db } from "@/db/client";
import { supportGrants, supportViews } from "@/db/schema";
import { withSchool } from "@/db/tenant";
import { auditAs } from "@/features/audit/record";
import { assertCan, type Actor } from "@/features/permissions/actor";
import { scopeLabel, supportState } from "@/features/platform/support-rules";
import { InputError } from "@/lib/input-error";

export async function listSupportRequests(actor: Actor, now = new Date(), db: Db = getDb()) {
  assertCan(actor, "users.manage");
  return withSchool(
    actor.schoolId,
    async (tx) => {
      const grants = await tx.select().from(supportGrants).orderBy(desc(supportGrants.requestedAt)).limit(50);
      const views = await tx.select().from(supportViews).orderBy(desc(supportViews.viewedAt)).limit(100);
      return { grants: grants.map((g) => ({ ...g, state: supportState(g, now) })), views };
    },
    db,
  );
}

async function change(actor: Actor, grantId: string, kind: "grant" | "decline" | "end", now: Date, db: Db) {
  assertCan(actor, "users.manage");
  await withSchool(
    actor.schoolId,
    async (tx) => {
      // RLS: another school's request finds nothing.
      const [grant] = await tx.select().from(supportGrants).where(eq(supportGrants.id, grantId));
      if (!grant) throw new InputError("That request no longer exists.");
      const state = supportState(grant, now);
      if (kind === "end") {
        if (state !== "open") throw new InputError("This access has already ended.");
        await tx.update(supportGrants).set({ endedAt: now, endedByName: actor.fullName }).where(eq(supportGrants.id, grantId));
      } else {
        if (state !== "requested") throw new InputError("This request has already been decided.");
        await tx
          .update(supportGrants)
          .set(
            kind === "grant"
              ? { status: "granted", decidedBy: actor.userId, decidedByName: actor.fullName, decidedAt: now, endsAt: new Date(now.getTime() + grant.hours * 3_600_000) }
              : { status: "declined", decidedBy: actor.userId, decidedByName: actor.fullName, decidedAt: now },
          )
          .where(eq(supportGrants.id, grantId));
      }
      const what = scopeLabel(grant.scope).toLowerCase();
      await auditAs(tx, actor, {
        action: `support.${kind === "grant" ? "granted" : kind === "decline" ? "declined" : "ended"}`,
        summary:
          kind === "grant"
            ? `Granted Edupilot support ${what} for ${grant.hours} h (${grant.requestedByName})`
            : kind === "decline"
              ? `Declined Edupilot support's request for ${what} (${grant.requestedByName})`
              : `Ended Edupilot support's ${what} early`,
        recordType: "support_grant",
        recordId: grantId,
        recordLabel: grant.requestedByName,
        oldValue: { state },
        newValue: { state: kind === "grant" ? "open" : kind === "decline" ? "declined" : "ended" },
      });
    },
    db,
  );
}

export const grantSupport = (actor: Actor, grantId: string, now = new Date(), db: Db = getDb()) => change(actor, grantId, "grant", now, db);
export const declineSupport = (actor: Actor, grantId: string, now = new Date(), db: Db = getDb()) => change(actor, grantId, "decline", now, db);
export const endSupportGrant = (actor: Actor, grantId: string, now = new Date(), db: Db = getDb()) => change(actor, grantId, "end", now, db);
