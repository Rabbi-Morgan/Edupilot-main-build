// The signed-in person and what they may do. Every server action and protected page
// works from an Actor; permissions are checked here on the server, never only in the UI.
import { eq } from "drizzle-orm";
import { getDb, type Db, type DbOrTx } from "@/db/client";
import { groupPermissions, groups, schools, userGroups } from "@/db/schema";
import { withSchool } from "@/db/tenant";
import { allowedPermissions, featuresOf, type SchoolState } from "@/features/school-features/rules";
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
  school: SchoolState;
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
  // Given by findSession (same query as the session). Tests may leave it out: then it is read here.
  school?: SchoolState;
};

export async function loadActor(person: Person, db: Db = getDb()): Promise<Actor> {
  return withSchool(
    person.schoolId,
    async (tx) => {
      // Sent together: one round trip to the database instead of two.
      const [memberOf, rows] = await Promise.all([
        tx
          .select({ id: groups.id, key: groups.key, name: groups.name })
          .from(userGroups)
          .innerJoin(groups, eq(groups.id, userGroups.groupId))
          .where(eq(userGroups.userId, person.userId))
          .orderBy(groups.name),
        tx
          .selectDistinct({ permission: groupPermissions.permission })
          .from(groupPermissions)
          .innerJoin(userGroups, eq(userGroups.groupId, groupPermissions.groupId))
          .where(eq(userGroups.userId, person.userId)),
      ]);

      const school = person.school ?? (await readSchoolState(tx));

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

// Only when the caller did not pass the school (tests): the school's own row, through RLS.
async function readSchoolState(tx: DbOrTx): Promise<SchoolState> {
  const [row] = await tx.select().from(schools);
  if (!row) throw new Error("The school's own row is not readable.");
  return { status: row.status, graceEndsOn: row.graceEndsOn, features: featuresOf(row) };
}
