// The signed-in person and what they may do. Every server action and protected page
// works from an Actor; permissions are checked here on the server, never only in the UI.
import { eq } from "drizzle-orm";
import { getDb, type Db } from "@/db/client";
import { groupPermissions, groups, schools, userGroups, type SchoolStatus } from "@/db/schema";
import { withSchool } from "@/db/tenant";
import { allowedPermissions, featuresOf, type Features } from "@/features/school-features/rules";
import type { Permission } from "./catalogue";

export type Actor = {
  // The session (device) this request came from.
  sessionId: string;
  userId: string;
  schoolId: string;
  fullName: string;
  email: string;
  schoolName: string;
  groups: { key: string; name: string }[];
  // The union of the permissions of every group the person is in, less the modules the school's
  // feature switches turn off (and, while the school is suspended, all but the gate).
  permissions: ReadonlySet<string>;
  // Set by the platform owner (Platform Console). Grace: the Administrator sees a banner.
  school: { status: SchoolStatus; graceEndsOn: string | null; features: Features };
};

export class ForbiddenError extends Error {
  constructor(permission: string) {
    super(`You do not have permission to do this (${permission}).`);
    this.name = "ForbiddenError";
  }
}

export function can(actor: Actor, permission: Permission): boolean {
  return actor.permissions.has(permission);
}

// Use at the top of every server action and service function that changes or reads
// protected data. Throws, so nothing after it runs for someone without the permission.
export function assertCan(actor: Actor, permission: Permission): void {
  if (!can(actor, permission)) throw new ForbiddenError(permission);
}

type Person = {
  sessionId: string;
  userId: string;
  schoolId: string;
  fullName: string;
  email: string;
  schoolName: string;
};

export async function loadActor(person: Person, db: Db = getDb()): Promise<Actor> {
  return withSchool(
    person.schoolId,
    async (tx) => {
      const memberOf = await tx
        .select({ id: groups.id, key: groups.key, name: groups.name })
        .from(userGroups)
        .innerJoin(groups, eq(groups.id, userGroups.groupId))
        .where(eq(userGroups.userId, person.userId))
        .orderBy(groups.name);

      const rows = await tx
        .selectDistinct({ permission: groupPermissions.permission })
        .from(groupPermissions)
        .innerJoin(userGroups, eq(userGroups.groupId, groupPermissions.groupId))
        .where(eq(userGroups.userId, person.userId));

      const [row] = await tx.select().from(schools);
      if (!row) throw new Error("The school's own row is not readable.");
      const school = { status: row.status, graceEndsOn: row.graceEndsOn, features: featuresOf(row) };

      return {
        ...person,
        groups: memberOf.map(({ key, name }) => ({ key, name })),
        permissions: allowedPermissions(
          rows.map((r) => r.permission),
          school,
        ),
        school,
      };
    },
    db,
  );
}
