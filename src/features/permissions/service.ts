// The Permissions matrix (Figma A04.2): which group may do what.
import { and, asc, eq, sql } from "drizzle-orm";
import { getDb, type Db } from "@/db/client";
import { groupPermissions, groups } from "@/db/schema";
import { withSchool } from "@/db/tenant";
import { recordAudit } from "@/features/audit/record";
import { assertCan, type Actor } from "./actor";
import { GROUP_KEYS, isLocked, isPermission, PERMISSIONS } from "./catalogue";

export class PermissionChangeError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "PermissionChangeError";
  }
}

export type Matrix = {
  groups: { id: string; key: string; name: string }[];
  // "groupId:permission" for every tick that is on.
  granted: Set<string>;
};

export async function getMatrix(actor: Actor, db: Db = getDb()): Promise<Matrix> {
  assertCan(actor, "users.view");
  return withSchool(
    actor.schoolId,
    async (tx) => {
      const all = await tx
        .select({ id: groups.id, key: groups.key, name: groups.name })
        .from(groups)
        .orderBy(asc(groups.name));
      // Standard groups in the plan's order, any custom ones after.
      const order = (key: string) => {
        const i = (GROUP_KEYS as readonly string[]).indexOf(key);
        return i === -1 ? GROUP_KEYS.length : i;
      };
      all.sort((a, b) => order(a.key) - order(b.key));

      const rows = await tx
        .select({ groupId: groupPermissions.groupId, permission: groupPermissions.permission })
        .from(groupPermissions);
      return { groups: all, granted: new Set(rows.map((r) => `${r.groupId}:${r.permission}`)) };
    },
    db,
  );
}

export async function setGroupPermission(
  actor: Actor,
  input: { groupId: string; permission: string; enabled: boolean },
  db: Db = getDb(),
): Promise<void> {
  assertCan(actor, "users.manage");
  if (!isPermission(input.permission)) throw new PermissionChangeError("Unknown permission.");
  // Figma: fee and payment rows "cannot be changed".
  if (isLocked(input.permission)) {
    throw new PermissionChangeError("Fee and payment access is fixed and cannot be changed.");
  }
  const label = PERMISSIONS.find((p) => p.key === input.permission)!.label;

  await withSchool(
    actor.schoolId,
    async (tx) => {
      const [group] = await tx.select().from(groups).where(eq(groups.id, input.groupId));
      if (!group) throw new PermissionChangeError("That group was not found.");

      if (input.enabled) {
        const inserted = await tx
          .insert(groupPermissions)
          .values({ schoolId: actor.schoolId, groupId: group.id, permission: input.permission })
          .onConflictDoNothing()
          .returning();
        if (inserted.length === 0) return;
      } else {
        // An Administrator must not lock everyone out of this page.
        if (input.permission === "users.manage" && group.key === "administrator") {
          throw new PermissionChangeError("Administrator must keep “Manage users and roles”.");
        }
        const removed = await tx
          .delete(groupPermissions)
          .where(
            and(
              eq(groupPermissions.groupId, group.id),
              eq(groupPermissions.permission, input.permission),
            ),
          )
          .returning();
        if (removed.length === 0) return;
      }

      await recordAudit(tx, {
        schoolId: actor.schoolId,
        actorUserId: actor.userId,
        actorName: actor.fullName,
        action: "permission.changed",
        summary: `${input.enabled ? "Allowed" : "Removed"} “${label}”`,
        recordType: "group",
        recordId: group.id,
        recordLabel: group.name,
        oldValue: { [input.permission]: !input.enabled },
        newValue: { [input.permission]: input.enabled },
      });
    },
    db,
  );
}

export async function resetPermissions(actor: Actor, db: Db = getDb()): Promise<void> {
  assertCan(actor, "users.manage");
  await withSchool(
    actor.schoolId,
    async (tx) => {
      // Same SQL function that seeds new schools (drizzle/0003_s1_rls.sql).
      await tx.execute(sql`select edupilot_seed_school(${actor.schoolId}::uuid, true)`);
      await recordAudit(tx, {
        schoolId: actor.schoolId,
        actorUserId: actor.userId,
        actorName: actor.fullName,
        action: "permission.reset",
        summary: "Reset all permissions to the defaults",
        recordType: "school",
        recordLabel: actor.schoolName,
      });
    },
    db,
  );
}
