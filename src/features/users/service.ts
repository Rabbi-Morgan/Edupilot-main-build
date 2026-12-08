// Users and their groups. Every function checks the actor's permission first and works
// inside withSchool(), so it only ever touches the actor's own school.
import { and, asc, eq, gt, ilike, inArray, isNull, or, sql } from "drizzle-orm";
import { getDb, type Db } from "@/db/client";
import { groups, sessions, userGroups, users, type UserStatus } from "@/db/schema";
import { withSchool, type TenantTx } from "@/db/tenant";
import { recordAudit } from "@/features/audit/record";
import { isValidEmail, normaliseEmail, requestSignIn } from "@/features/auth/sign-in";
import { assertCan, type Actor } from "@/features/permissions/actor";

export class UserInputError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "UserInputError";
  }
}

export type UserRow = {
  id: string;
  fullName: string;
  email: string;
  status: UserStatus;
  lastSignInAt: Date | null;
  activeSessions: number;
  groups: { id: string; key: string; name: string }[];
};

async function groupsByUser(tx: TenantTx, userIds: string[]) {
  const map = new Map<string, UserRow["groups"]>();
  if (userIds.length === 0) return map;
  const rows = await tx
    .select({ userId: userGroups.userId, id: groups.id, key: groups.key, name: groups.name })
    .from(userGroups)
    .innerJoin(groups, eq(groups.id, userGroups.groupId))
    .where(inArray(userGroups.userId, userIds))
    .orderBy(asc(groups.name));
  for (const r of rows) {
    const list = map.get(r.userId) ?? [];
    list.push({ id: r.id, key: r.key, name: r.name });
    map.set(r.userId, list);
  }
  return map;
}

export async function listUsers(
  actor: Actor,
  filters: { search?: string; groupKey?: string } = {},
  db: Db = getDb(),
): Promise<UserRow[]> {
  assertCan(actor, "users.view");
  return withSchool(
    actor.schoolId,
    async (tx) => {
      const search = filters.search?.trim();
      const conditions = [];
      if (search) {
        conditions.push(or(ilike(users.fullName, `%${search}%`), ilike(users.email, `%${search}%`)));
      }
      if (filters.groupKey) {
        conditions.push(
          inArray(
            users.id,
            tx
              .select({ id: userGroups.userId })
              .from(userGroups)
              .innerJoin(groups, eq(groups.id, userGroups.groupId))
              .where(eq(groups.key, filters.groupKey)),
          ),
        );
      }

      const rows = await tx
        .select({
          id: users.id,
          fullName: users.fullName,
          email: users.email,
          status: users.status,
          lastSignInAt: users.lastSignInAt,
        })
        .from(users)
        .where(conditions.length ? and(...conditions) : undefined)
        .orderBy(asc(users.fullName));

      const ids = rows.map((r) => r.id);
      const byUser = await groupsByUser(tx, ids);
      const sessionCounts = await liveSessionCounts(tx, ids);
      return rows.map((r) => ({
        ...r,
        activeSessions: sessionCounts.get(r.id) ?? 0,
        groups: byUser.get(r.id) ?? [],
      }));
    },
    db,
  );
}

export async function getUser(actor: Actor, userId: string, db: Db = getDb()): Promise<UserRow | null> {
  assertCan(actor, "users.view");
  return withSchool(
    actor.schoolId,
    async (tx) => {
      const [row] = await tx
        .select({
          id: users.id,
          fullName: users.fullName,
          email: users.email,
          status: users.status,
          lastSignInAt: users.lastSignInAt,
        })
        .from(users)
        .where(eq(users.id, userId));
      if (!row) return null;
      const sessionCounts = await liveSessionCounts(tx, [userId]);
      const byUser = await groupsByUser(tx, [userId]);
      return { ...row, activeSessions: sessionCounts.get(userId) ?? 0, groups: byUser.get(userId) ?? [] };
    },
    db,
  );
}

export type GroupWithMembers = {
  id: string;
  key: string;
  name: string;
  members: { id: string; fullName: string; email: string; status: UserStatus }[];
};

// Plan S1: "Director can see every person in every group".
export async function listGroups(actor: Actor, db: Db = getDb()): Promise<GroupWithMembers[]> {
  assertCan(actor, "users.view");
  return withSchool(
    actor.schoolId,
    async (tx) => {
      const all = await tx.select({ id: groups.id, key: groups.key, name: groups.name }).from(groups);
      const members = await tx
        .select({
          groupId: userGroups.groupId,
          id: users.id,
          fullName: users.fullName,
          email: users.email,
          status: users.status,
        })
        .from(userGroups)
        .innerJoin(users, eq(users.id, userGroups.userId))
        .orderBy(asc(users.fullName));
      return all.map((g) => ({
        ...g,
        members: members
          .filter((m) => m.groupId === g.id)
          .map((m) => ({ id: m.id, fullName: m.fullName, email: m.email, status: m.status })),
      }));
    },
    db,
  );
}

// Signed-in devices per person: not signed out and not expired.
async function liveSessionCounts(tx: TenantTx, userIds: string[]) {
  const counts = new Map<string, number>();
  if (userIds.length === 0) return counts;
  const rows = await tx
    .select({ userId: sessions.userId, count: sql<number>`count(*)::int` })
    .from(sessions)
    .where(
      and(
        inArray(sessions.userId, userIds),
        isNull(sessions.revokedAt),
        gt(sessions.expiresAt, new Date()),
      ),
    )
    .groupBy(sessions.userId);
  for (const row of rows) counts.set(row.userId, row.count);
  return counts;
}

// Only ids that are real groups of this school survive (RLS hides other schools' groups).
async function validGroups(tx: TenantTx, groupIds: string[]) {
  if (groupIds.length === 0) return [];
  return tx
    .select({ id: groups.id, key: groups.key, name: groups.name })
    .from(groups)
    .where(inArray(groups.id, groupIds));
}

async function countOtherActiveAdministrators(tx: TenantTx, exceptUserId: string) {
  const [{ count }] = await tx
    .select({ count: sql<number>`count(*)::int` })
    .from(userGroups)
    .innerJoin(groups, eq(groups.id, userGroups.groupId))
    .innerJoin(users, eq(users.id, userGroups.userId))
    .where(
      and(
        eq(groups.key, "administrator"),
        sql`${users.id} <> ${exceptUserId}`,
        sql`${users.status} <> 'disabled'`,
      ),
    );
  return count;
}

export async function inviteUser(
  actor: Actor,
  input: { fullName: string; email: string; groupIds: string[] },
  db: Db = getDb(),
): Promise<{ id: string }> {
  assertCan(actor, "users.manage");
  const fullName = input.fullName.trim();
  const email = normaliseEmail(input.email);
  if (!fullName) throw new UserInputError("Enter the person's full name.");
  if (!isValidEmail(email)) throw new UserInputError("Enter a valid email address.");

  const created = await withSchool(
    actor.schoolId,
    async (tx) => {
      const [existing] = await tx.select({ id: users.id }).from(users).where(eq(users.email, email));
      if (existing) throw new UserInputError("Someone at this school already uses this email.");

      const chosen = await validGroups(tx, input.groupIds);
      if (chosen.length === 0) throw new UserInputError("Choose at least one group.");

      const [user] = await tx
        .insert(users)
        .values({ schoolId: actor.schoolId, email, fullName, status: "invited" })
        .returning({ id: users.id });
      await tx
        .insert(userGroups)
        .values(chosen.map((g) => ({ schoolId: actor.schoolId, userId: user.id, groupId: g.id })));

      await recordAudit(tx, {
        schoolId: actor.schoolId,
        actorUserId: actor.userId,
        actorName: actor.fullName,
        action: "user.invited",
        summary: `Invited as ${chosen.map((g) => g.name).join(", ")}`,
        recordType: "user",
        recordId: user.id,
        recordLabel: fullName,
        newValue: { email, groups: chosen.map((g) => g.key) },
      });
      return user;
    },
    db,
  );

  // After the commit: the invitation is simply a sign-in email.
  await requestSignIn(db, email);
  return created;
}

export async function setUserGroups(
  actor: Actor,
  userId: string,
  groupIds: string[],
  db: Db = getDb(),
): Promise<void> {
  assertCan(actor, "users.manage");
  await withSchool(
    actor.schoolId,
    async (tx) => {
      const [user] = await tx.select().from(users).where(eq(users.id, userId));
      if (!user) throw new UserInputError("That person was not found.");

      const chosen = await validGroups(tx, groupIds);
      const before = (await groupsByUser(tx, [userId])).get(userId) ?? [];

      const wasAdmin = before.some((g) => g.key === "administrator");
      const staysAdmin = chosen.some((g) => g.key === "administrator");
      if (wasAdmin && !staysAdmin && (await countOtherActiveAdministrators(tx, userId)) === 0) {
        throw new UserInputError("The school needs at least one Administrator. Add another first.");
      }

      await tx.delete(userGroups).where(eq(userGroups.userId, userId));
      if (chosen.length > 0) {
        await tx
          .insert(userGroups)
          .values(chosen.map((g) => ({ schoolId: actor.schoolId, userId, groupId: g.id })));
      }

      await recordAudit(tx, {
        schoolId: actor.schoolId,
        actorUserId: actor.userId,
        actorName: actor.fullName,
        action: "user.groups_changed",
        summary: `Changed groups from ${before.map((g) => g.name).join(", ") || "none"} to ${
          chosen.map((g) => g.name).join(", ") || "none"
        }`,
        recordType: "user",
        recordId: userId,
        recordLabel: user.fullName,
        oldValue: before.map((g) => g.key).sort(),
        newValue: chosen.map((g) => g.key).sort(),
      });
    },
    db,
  );
}

export async function setUserDisabled(
  actor: Actor,
  userId: string,
  disabled: boolean,
  db: Db = getDb(),
): Promise<void> {
  assertCan(actor, "users.manage");
  if (disabled && userId === actor.userId) {
    throw new UserInputError("You cannot disable your own account.");
  }
  await withSchool(
    actor.schoolId,
    async (tx) => {
      const [user] = await tx.select().from(users).where(eq(users.id, userId));
      if (!user) throw new UserInputError("That person was not found.");
      if (disabled && (await countOtherActiveAdministrators(tx, userId)) === 0) {
        const isAdmin = ((await groupsByUser(tx, [userId])).get(userId) ?? []).some(
          (g) => g.key === "administrator",
        );
        if (isAdmin) throw new UserInputError("The school needs at least one Administrator.");
      }

      // Re-enabling returns someone to "invited" if they never signed in.
      const next: UserStatus = disabled ? "disabled" : user.lastSignInAt ? "active" : "invited";
      if (next === user.status) return;

      await tx.update(users).set({ status: next }).where(eq(users.id, userId));
      if (disabled) {
        await tx
          .update(sessions)
          .set({ revokedAt: new Date() })
          .where(and(eq(sessions.userId, userId), isNull(sessions.revokedAt)));
      }
      await recordAudit(tx, {
        schoolId: actor.schoolId,
        actorUserId: actor.userId,
        actorName: actor.fullName,
        action: disabled ? "user.disabled" : "user.enabled",
        summary: disabled ? "Disabled the account" : "Enabled the account",
        recordType: "user",
        recordId: userId,
        recordLabel: user.fullName,
        oldValue: user.status,
        newValue: next,
      });
    },
    db,
  );
}

export async function resendInvite(actor: Actor, userId: string, db: Db = getDb()): Promise<void> {
  assertCan(actor, "users.manage");
  const user = await withSchool(
    actor.schoolId,
    async (tx) => {
      const [row] = await tx.select().from(users).where(eq(users.id, userId));
      if (!row) throw new UserInputError("That person was not found.");
      if (row.status === "disabled") throw new UserInputError("Enable the account first.");
      await recordAudit(tx, {
        schoolId: actor.schoolId,
        actorUserId: actor.userId,
        actorName: actor.fullName,
        action: "user.invite_resent",
        summary: "Sent a new sign-in email",
        recordType: "user",
        recordId: row.id,
        recordLabel: row.fullName,
      });
      return row;
    },
    db,
  );
  await requestSignIn(db, user.email);
}
