// Users and their groups. Every function checks the actor's permission first and works
// inside withSchool(), so it only ever touches the actor's own school.
import { and, asc, desc, eq, gt, ilike, inArray, isNull, or, sql } from "drizzle-orm";
import { getDb, type Db } from "@/db/client";
import { accountLinks, families, groups, guardians, pupils, schools, sessions, userGroups, users, type UserStatus } from "@/db/schema";
import { withSchool, type TenantTx } from "@/db/tenant";
import { recordAudit } from "@/features/audit/record";
import { createAccountLink, INVITATION_DAYS, sendInvitationEmail } from "@/features/auth/account-links";
import { isValidEmail, normaliseEmail, normaliseUsername, usernameProblem } from "@/features/auth/identifiers";
import { assertCan, type Actor } from "@/features/permissions/actor";
import { accountStatus, type AccountStatus, type LatestInvitation } from "./account-status";
import { freeUsername } from "./usernames";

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
  username: string;
  status: UserStatus;
  // What the Administrator sees about sign-in (never a password).
  account: AccountStatus;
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
        conditions.push(or(ilike(users.fullName, `%${search}%`), ilike(users.email, `%${search}%`), ilike(users.username, `%${search}%`)));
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
          username: users.username,
          status: users.status,
          lockedUntil: users.lockedUntil,
          lastSignInAt: users.lastSignInAt,
        })
        .from(users)
        .where(conditions.length ? and(...conditions) : undefined)
        .orderBy(asc(users.fullName));

      const ids = rows.map((r) => r.id);
      const byUser = await groupsByUser(tx, ids);
      const sessionCounts = await liveSessionCounts(tx, ids);
      const invitations = await latestInvitations(tx, ids);
      const now = new Date();
      return rows.map(({ lockedUntil, ...r }) => ({
        ...r,
        account: accountStatus({ status: r.status, lockedUntil }, invitations.get(r.id) ?? null, now),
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
          username: users.username,
          status: users.status,
          lockedUntil: users.lockedUntil,
          lastSignInAt: users.lastSignInAt,
        })
        .from(users)
        .where(eq(users.id, userId));
      if (!row) return null;
      const sessionCounts = await liveSessionCounts(tx, [userId]);
      const byUser = await groupsByUser(tx, [userId]);
      const invitation = (await latestInvitations(tx, [userId])).get(userId) ?? null;
      const { lockedUntil, ...rest } = row;
      return {
        ...rest,
        account: accountStatus({ status: row.status, lockedUntil }, invitation, new Date()),
        activeSessions: sessionCounts.get(userId) ?? 0,
        groups: byUser.get(userId) ?? [],
      };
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

// The newest invitation per person (for "Invited" or "Invitation expired").
async function latestInvitations(tx: TenantTx, userIds: string[]) {
  const map = new Map<string, LatestInvitation>();
  if (userIds.length === 0) return map;
  const rows = await tx
    .selectDistinctOn([accountLinks.userId], {
      userId: accountLinks.userId,
      expiresAt: accountLinks.expiresAt,
      usedAt: accountLinks.usedAt,
      revokedAt: accountLinks.revokedAt,
    })
    .from(accountLinks)
    .where(and(inArray(accountLinks.userId, userIds), eq(accountLinks.kind, "invitation")))
    .orderBy(accountLinks.userId, desc(accountLinks.createdAt));
  for (const { userId, ...invitation } of rows) map.set(userId, invitation);
  return map;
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

// The Administrator adds a staff member or a parent (Parent group): name, email, username and
// groups. The account starts "invited" with no password. With sendInvitation (the default) the
// invitation email goes at once; otherwise it can be sent later from the person's page.
export async function inviteUser(
  actor: Actor,
  input: { fullName: string; email: string; username?: string; groupIds: string[]; sendInvitation?: boolean },
  db: Db = getDb(),
): Promise<{ id: string }> {
  assertCan(actor, "users.manage");
  const fullName = input.fullName.trim();
  const email = normaliseEmail(input.email);
  const wanted = normaliseUsername(input.username ?? "");
  if (!fullName) throw new UserInputError("Enter the person's full name.");
  if (!isValidEmail(email)) throw new UserInputError("Enter a valid email address.");
  if (wanted) {
    const problem = usernameProblem(wanted);
    if (problem) throw new UserInputError(problem);
  }

  const created = await withSchool(
    actor.schoolId,
    async (tx) => {
      const [existing] = await tx.select({ id: users.id }).from(users).where(eq(users.email, email));
      if (existing) throw new UserInputError("Someone at this school already uses this email.");
      if (wanted) {
        const [taken] = await tx.select({ id: users.id }).from(users).where(eq(users.username, wanted));
        if (taken) throw new UserInputError("Someone at this school already has this username. Choose another.");
      }
      const username = wanted || (await freeUsername(tx, email));

      const chosen = await validGroups(tx, input.groupIds);
      if (chosen.length === 0) throw new UserInputError("Choose at least one group.");

      const [user] = await tx
        .insert(users)
        .values({ schoolId: actor.schoolId, email, username, fullName, status: "invited" })
        .returning({ id: users.id });
      await tx
        .insert(userGroups)
        .values(chosen.map((g) => ({ schoolId: actor.schoolId, userId: user.id, groupId: g.id })));

      await recordAudit(tx, {
        schoolId: actor.schoolId,
        actorUserId: actor.userId,
        actorName: actor.fullName,
        action: "user.invited",
        summary: `Added as ${chosen.map((g) => g.name).join(", ")}`,
        recordType: "user",
        recordId: user.id,
        recordLabel: fullName,
        newValue: { email, username, groups: chosen.map((g) => g.key) },
      });
      return user;
    },
    db,
  );

  if (input.sendInvitation !== false) await sendInvitation(actor, created.id, db);
  return created;
}

// Sends (or sends again) the invitation email: a new link for 30 days, which cancels any older
// invitation link. Only for someone who has not set a password yet.
export async function sendInvitation(actor: Actor, userId: string, db: Db = getDb(), now = new Date()): Promise<void> {
  assertCan(actor, "users.manage");
  const { person, token } = await withSchool(
    actor.schoolId,
    async (tx) => {
      const [person] = await tx
        .select({ id: users.id, fullName: users.fullName, email: users.email, username: users.username, status: users.status, schoolName: schools.name })
        .from(users)
        .innerJoin(schools, eq(schools.id, users.schoolId))
        .where(eq(users.id, userId));
      if (!person) throw new UserInputError("That person was not found.");
      if (person.status === "disabled") throw new UserInputError("Enable the account first.");
      if (person.status === "active") throw new UserInputError("This person has already set a password. They can use Forgot password.");
      const token = await createAccountLink(tx, { schoolId: actor.schoolId, userId, kind: "invitation", createdBy: actor.userId }, now);
      await recordAudit(tx, {
        schoolId: actor.schoolId,
        actorUserId: actor.userId,
        actorName: actor.fullName,
        action: "auth.invitation_sent",
        summary: `Sent an invitation to ${person.email} (works for ${INVITATION_DAYS} days)`,
        recordType: "user",
        recordId: person.id,
        recordLabel: person.fullName,
      });
      return { person, token };
    },
    db,
  );
  // After the commit, so a failed email never leaves a half-made invitation unrecorded.
  await sendInvitationEmail(person, token);
}

// Go-live help: an invitation for everyone still waiting whose last link has expired or who was
// never invited. People with a working invitation are left alone.
export async function inviteAllWaiting(actor: Actor, db: Db = getDb(), now = new Date()): Promise<{ sent: number }> {
  assertCan(actor, "users.manage");
  const waiting = (await listUsers(actor, {}, db)).filter((u) => u.account === "Not invited yet" || u.account === "Invitation expired");
  for (const person of waiting) await sendInvitation(actor, person.id, db, now);
  return { sent: waiting.length };
}

// Makes an invited parent account (Parent group) for every guardian with an email whose child
// is active, so the Administrator can invite them. A staff member who is also a guardian keeps
// their account and joins Parent. Disabled accounts are left alone. No email is sent here.
export async function addGuardianAccounts(actor: Actor, db: Db = getDb()): Promise<{ created: number; joined: number }> {
  assertCan(actor, "users.manage");
  return withSchool(
    actor.schoolId,
    async (tx) => {
      const [parentGroup] = await tx.select({ id: groups.id }).from(groups).where(eq(groups.key, "parent"));
      if (!parentGroup) throw new UserInputError("This school has no Parent group.");
      const found = await tx
        .selectDistinctOn([sql`lower(${guardians.email})`], { email: sql<string>`lower(${guardians.email})`, fullName: guardians.fullName })
        .from(guardians)
        .innerJoin(families, eq(families.id, guardians.familyId))
        .innerJoin(pupils, and(eq(pupils.familyId, families.id), eq(pupils.status, "active")))
        .where(sql`coalesce(${guardians.email}, '') <> ''`)
        .orderBy(sql`lower(${guardians.email})`, guardians.fullName);

      let created = 0;
      let joined = 0;
      for (const guardian of found) {
        if (!isValidEmail(guardian.email)) continue;
        let [account] = await tx.select({ id: users.id, status: users.status, fullName: users.fullName }).from(users).where(eq(users.email, guardian.email));
        if (account?.status === "disabled") continue;
        const isNew = !account;
        if (!account) {
          const username = await freeUsername(tx, guardian.email);
          [account] = await tx
            .insert(users)
            .values({ schoolId: actor.schoolId, email: guardian.email, username, fullName: guardian.fullName, status: "invited" })
            .returning({ id: users.id, status: users.status, fullName: users.fullName });
        }
        const added = await tx
          .insert(userGroups)
          .values({ schoolId: actor.schoolId, userId: account.id, groupId: parentGroup.id })
          .onConflictDoNothing()
          .returning({ userId: userGroups.userId });
        if (added.length === 0) continue;
        if (isNew) created++;
        else joined++;
        await recordAudit(tx, {
          schoolId: actor.schoolId,
          actorUserId: actor.userId,
          actorName: actor.fullName,
          action: isNew ? "parent.account_created" : "parent.group_added",
          summary: isNew ? `Made a parent account for ${account.fullName}` : `Added ${account.fullName} to Parent (guardian on record)`,
          recordType: "user",
          recordId: account.id,
          recordLabel: guardian.email,
        });
      }
      return { created, joined };
    },
    db,
  );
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

// The Users table's "Resend" button.
export async function resendInvite(actor: Actor, userId: string, db: Db = getDb()): Promise<void> {
  await sendInvitation(actor, userId, db);
}
