// Small helpers that create schools, people and actors directly in a test database.
// They use the owner connection on purpose: they set up data for several schools.
import { randomUUID } from "node:crypto";
import { and, eq, inArray } from "drizzle-orm";
import type { Db } from "@/db/client";
import { groups, schools, userGroups, users, type UserStatus } from "@/db/schema";
import { loadActor, type Actor } from "@/features/permissions/actor";

export async function createSchool(db: Db, slug: string) {
  // The insert trigger gives the school its standard groups and permissions.
  const [school] = await db
    .insert(schools)
    .values({ name: `School ${slug}`, slug })
    .returning();
  return school;
}

export async function createUser(
  db: Db,
  schoolId: string,
  input: { email: string; name?: string; groups?: string[]; status?: UserStatus },
) {
  const [user] = await db
    .insert(users)
    .values({
      schoolId,
      email: input.email.toLowerCase(),
      // Unique in the school because the email is: "grace@t.ng" → "grace_t.ng".
      username: input.email.toLowerCase().replace("@", "_"),
      fullName: input.name ?? input.email.split("@")[0],
      status: input.status ?? "active",
    })
    .returning();
  if (input.groups?.length) {
    const found = await db
      .select({ id: groups.id })
      .from(groups)
      .where(and(eq(groups.schoolId, schoolId), inArray(groups.key, input.groups)));
    await db
      .insert(userGroups)
      .values(found.map((g) => ({ schoolId, userId: user.id, groupId: g.id })));
  }
  return user;
}

export async function actorFor(
  db: Db,
  user: { id: string; schoolId: string; fullName: string; email: string },
  sessionId: string = randomUUID(),
): Promise<Actor> {
  return loadActor(
    {
      sessionId,
      userId: user.id,
      schoolId: user.schoolId,
      fullName: user.fullName,
      email: user.email,
      schoolName: "Test school",
    },
    db,
  );
}

export async function groupId(db: Db, schoolId: string, key: string) {
  const [g] = await db
    .select({ id: groups.id })
    .from(groups)
    .where(and(eq(groups.schoolId, schoolId), eq(groups.key, key)));
  return g.id;
}
