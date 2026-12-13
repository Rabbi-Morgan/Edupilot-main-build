// Users and their groups. Every function checks the actor's permission first and works
// inside withSchool(), so it only ever touches the actor's own school.
import { and, asc, desc, eq, exists, gt, ilike, inArray, isNotNull, isNull, lte, not, or, sql } from "drizzle-orm";
import { getDb, type Db } from "@/db/client";
import { accountLinks, families, groups, guardians, pupils, schools, sessions, userGroups, users, type UserStatus } from "@/db/schema";
import { withSchool, type TenantTx } from "@/db/tenant";
import { recordAudit, recordAudits } from "@/features/audit/record";
import { createAccountLink, INVITATION_DAYS, sendInvitationEmail } from "@/features/auth/account-links";
import { isValidEmail, normaliseEmail, normaliseUsername, usernameFromEmail, usernameProblem } from "@/features/auth/identifiers";
import { recordErrorQuietly } from "@/features/operations/errors";
import { assertCan, type Actor } from "@/features/permissions/actor";
import { accountStatus, type AccountStatus, type LatestInvitation } from "./account-status";
import { freeUsername, nextFreeUsername } from "./usernames";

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

// One page of the Users list (50 people), so a school with thousands of staff and parents
// still opens quickly. `everyone` is the school's whole count, for "Showing x of y".
export const USERS_PAGE_SIZE = 50;

export type UsersPage = { rows: UserRow[]; total: number; everyone: number; page: number; pageCount: number; invitesQueued: number };

export async function listUsers(
  actor: Actor,
  filters: { search?: string; groupKey?: string; page?: number } = {},
  db: Db = getDb(),
): Promise<UsersPage> {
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
      const where = conditions.length ? and(...conditions) : undefined;

      const [{ total }] = await tx.select({ total: sql<number>`count(*)::int` }).from(users).where(where);
      const [{ everyone, invitesQueued }] = await tx
        .select({ everyone: sql<number>`count(*)::int`, invitesQueued: sql<number>`count(${users.inviteQueuedAt})::int` })
        .from(users);
      const pageCount = Math.max(1, Math.ceil(total / USERS_PAGE_SIZE));
      const page = Math.max(1, Math.min(filters.page ?? 1, pageCount));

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
        .where(where)
        .orderBy(asc(users.fullName), asc(users.id))
        .limit(USERS_PAGE_SIZE)
        .offset((page - 1) * USERS_PAGE_SIZE);

      const ids = rows.map((r) => r.id);
      const byUser = await groupsByUser(tx, ids);
      const sessionCounts = await liveSessionCounts(tx, ids);
      const invitations = await latestInvitations(tx, ids);
      const now = new Date();
      return {
        rows: rows.map(({ lockedUntil, ...r }) => ({
          ...r,
          account: accountStatus({ status: r.status, lockedUntil }, invitations.get(r.id) ?? null, now),
          activeSessions: sessionCounts.get(r.id) ?? 0,
          groups: byUser.get(r.id) ?? [],
        })),
        total,
        everyone,
        page,
        pageCount,
        invitesQueued,
      };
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
  memberCount: number;
  // The first GROUP_MEMBERS_SHOWN people only.
  members: { id: string; fullName: string; email: string; status: UserStatus }[];
};

// Plan S1: "Director can see every person in every group".
// Each group with how many people are in it and the first few of them (by name). The Parent
// group alone can hold thousands; the Users page, filtered by group, shows everyone.
export const GROUP_MEMBERS_SHOWN = 12;

export async function listGroups(actor: Actor, db: Db = getDb()): Promise<GroupWithMembers[]> {
  assertCan(actor, "users.view");
  return withSchool(
    actor.schoolId,
    async (tx) => {
      const all = await tx.select({ id: groups.id, key: groups.key, name: groups.name }).from(groups);
      const counts = await tx
        .select({ groupId: userGroups.groupId, n: sql<number>`count(*)::int` })
        .from(userGroups)
        .groupBy(userGroups.groupId);
      const ranked = tx
        .select({
          groupId: userGroups.groupId,
          id: users.id,
          fullName: users.fullName,
          email: users.email,
          status: users.status,
          place: sql<number>`row_number() over (partition by ${userGroups.groupId} order by ${users.fullName}, ${users.id})`.as("place"),
        })
        .from(userGroups)
        .innerJoin(users, eq(users.id, userGroups.userId))
        .as("ranked");
      const members = await tx
        .select()
        .from(ranked)
        .where(lte(ranked.place, GROUP_MEMBERS_SHOWN))
        .orderBy(asc(ranked.place));
      const countOf = new Map(counts.map((c) => [c.groupId, c.n]));
      return all.map((g) => ({
        ...g,
        memberCount: countOf.get(g.id) ?? 0,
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
  await inviteOne(actor.schoolId, { userId: actor.userId, fullName: actor.fullName }, userId, db, now);
}

// The invitation itself, for one person: used by the button above and by the background batch.
async function inviteOne(schoolId: string, sender: { userId: string | null; fullName: string }, userId: string, db: Db, now: Date) {
  const result = await withSchool(
    schoolId,
    async (tx) => {
      const [person] = await tx
        .select({ id: users.id, fullName: users.fullName, email: users.email, username: users.username, status: users.status, schoolName: schools.name, schoolSlug: schools.slug })
        .from(users)
        .innerJoin(schools, eq(schools.id, users.schoolId))
        .where(eq(users.id, userId));
      if (!person) throw new UserInputError("That person was not found.");
      // Handled now, so no longer waiting in the background queue. The problems below are
      // returned, not thrown, so this change is saved even when no invitation is sent.
      await tx.update(users).set({ inviteQueuedAt: null, inviteQueuedBy: null }).where(eq(users.id, userId));
      if (person.status === "disabled") return { problem: "Enable the account first." };
      if (person.status === "active") return { problem: "This person has already set a password. They can use Forgot password." };
      const token = await createAccountLink(tx, { schoolId, userId, kind: "invitation", createdBy: sender.userId }, now);
      await recordAudit(tx, {
        schoolId,
        actorUserId: sender.userId,
        actorName: sender.fullName,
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
  const { problem, person, token } = result;
  if (problem !== undefined || !person || !token) throw new UserInputError(problem ?? "That person was not found.");
  // After the commit, so a failed email never leaves a half-made invitation unrecorded.
  await sendInvitationEmail(person, token);
}

// Go-live help: an invitation for everyone still waiting whose last link has expired or who was
// never invited. People with a working invitation are left alone. A school can have thousands
// of people waiting, so this only puts them in the queue (one quick update); the regular job
// sends INVITE_BATCH of them every few minutes (sendQueuedInvitations).
export async function inviteAllWaiting(actor: Actor, db: Db = getDb(), now = new Date()): Promise<{ queued: number }> {
  assertCan(actor, "users.manage");
  return withSchool(
    actor.schoolId,
    async (tx) => {
      const workingLink = tx
        .select({ id: accountLinks.id })
        .from(accountLinks)
        .where(
          and(
            eq(accountLinks.userId, users.id),
            eq(accountLinks.kind, "invitation"),
            isNull(accountLinks.usedAt),
            isNull(accountLinks.revokedAt),
            gt(accountLinks.expiresAt, now),
          ),
        );
      const queued = await tx
        .update(users)
        .set({ inviteQueuedAt: now, inviteQueuedBy: actor.userId })
        .where(and(eq(users.status, "invited"), isNull(users.inviteQueuedAt), not(exists(workingLink))))
        .returning({ id: users.id });
      if (queued.length > 0) {
        await recordAudit(tx, {
          schoolId: actor.schoolId,
          actorUserId: actor.userId,
          actorName: actor.fullName,
          action: "auth.invitations_queued",
          summary: `Asked for invitations to ${queued.length} ${queued.length === 1 ? "person" : "people"} (sent in batches in the background)`,
        });
      }
      return { queued: queued.length };
    },
    db,
  );
}

// How many queued invitations one school sends per run of the regular job (every 5 minutes).
// Kept well inside the email provider's rate limit and the server's time limit.
export const INVITE_BATCH = 200;

// Part of the regular job (src/features/notices/tick.ts). Each invitation is sent and audited in
// the name of the Administrator who pressed "Invite everyone waiting". One person's problem
// (for example a rejected email address) never stops the rest.
export async function sendQueuedInvitations(schoolId: string, now: Date = new Date(), db: Db = getDb(), limit = INVITE_BATCH) {
  const batch = await withSchool(
    schoolId,
    async (tx) => {
      const rows = await tx
        .select({ id: users.id, senderId: users.inviteQueuedBy })
        .from(users)
        .where(isNotNull(users.inviteQueuedAt))
        .orderBy(asc(users.inviteQueuedAt), asc(users.id))
        .limit(limit);
      const senderIds = [...new Set(rows.map((r) => r.senderId).filter((id): id is string => id !== null))];
      const senders = senderIds.length
        ? await tx.select({ id: users.id, fullName: users.fullName }).from(users).where(inArray(users.id, senderIds))
        : [];
      const nameOf = new Map(senders.map((s) => [s.id, s.fullName]));
      return rows.map((r) => ({ id: r.id, sender: { userId: r.senderId, fullName: (r.senderId && nameOf.get(r.senderId)) || "Administrator" } }));
    },
    db,
  );
  let sent = 0;
  let failed = 0;
  for (const person of batch) {
    try {
      await inviteOne(schoolId, person.sender, person.id, db, now);
      sent++;
    } catch (error) {
      failed++;
      // A person who set a password or was disabled meanwhile needs nothing (inviteOne already
      // took them out of the queue). Anything else is the owner's to look at.
      if (!(error instanceof UserInputError)) {
        await withSchool(schoolId, (tx) => tx.update(users).set({ inviteQueuedAt: null, inviteQueuedBy: null }).where(eq(users.id, person.id)), db);
        await recordErrorQuietly({ place: `queued invitation school ${schoolId}`, message: error instanceof Error ? error.message : String(error) });
      }
    }
  }
  return { sent, failed };
}

// Makes an invited parent account (Parent group) for every guardian with an email whose child
// is active, so the Administrator can invite them. A staff member who is also a guardian keeps
// their account and joins Parent. Disabled accounts are left alone. No email is sent here.
// Works on the whole list at once (a few queries per 500 guardians, not five per guardian), so a
// school with 15,000 guardians finishes in seconds.
export async function addGuardianAccounts(actor: Actor, db: Db = getDb()): Promise<{ created: number; joined: number }> {
  assertCan(actor, "users.manage");
  return withSchool(
    actor.schoolId,
    async (tx) => {
      const [parentGroup] = await tx.select({ id: groups.id }).from(groups).where(eq(groups.key, "parent"));
      if (!parentGroup) throw new UserInputError("This school has no Parent group.");
      const found = (
        await tx
          .selectDistinctOn([sql`lower(${guardians.email})`], { email: sql<string>`lower(${guardians.email})`, fullName: guardians.fullName })
          .from(guardians)
          .innerJoin(families, eq(families.id, guardians.familyId))
          .innerJoin(pupils, and(eq(pupils.familyId, families.id), eq(pupils.status, "active")))
          .where(sql`coalesce(${guardians.email}, '') <> ''`)
          .orderBy(sql`lower(${guardians.email})`, guardians.fullName)
      ).filter((g) => isValidEmail(g.email));

      // Accounts that already exist for these emails (emails are stored in lower case).
      type Account = { id: string; status: UserStatus; fullName: string; email: string; isNew: boolean };
      const accounts = new Map<string, Account>();
      for (const part of chunks(found.map((g) => g.email), CHUNK)) {
        const rows = await tx.select({ id: users.id, status: users.status, fullName: users.fullName, email: users.email }).from(users).where(inArray(users.email, part));
        for (const r of rows) accounts.set(r.email, { ...r, isNew: false });
      }

      // New accounts, with usernames picked against every username the school already uses.
      const taken = new Set((await tx.select({ u: users.username }).from(users)).map((r) => r.u));
      const toMake = found
        .filter((g) => !accounts.has(g.email))
        .map((g) => {
          const username = nextFreeUsername(usernameFromEmail(g.email), taken);
          taken.add(username);
          return { schoolId: actor.schoolId, email: g.email, username, fullName: g.fullName, status: "invited" as const };
        });
      for (const part of chunks(toMake, CHUNK)) {
        const made = await tx.insert(users).values(part).returning({ id: users.id, status: users.status, fullName: users.fullName, email: users.email });
        for (const r of made) accounts.set(r.email, { ...r, isNew: true });
      }

      const joining = [...accounts.values()].filter((a) => a.status !== "disabled");
      const added = new Set<string>();
      for (const part of chunks(joining, CHUNK)) {
        const rows = await tx
          .insert(userGroups)
          .values(part.map((a) => ({ schoolId: actor.schoolId, userId: a.id, groupId: parentGroup.id })))
          .onConflictDoNothing()
          .returning({ userId: userGroups.userId });
        for (const r of rows) added.add(r.userId);
      }

      const changed = joining.filter((a) => added.has(a.id));
      await recordAudits(
        tx,
        changed.map((a) => ({
          schoolId: actor.schoolId,
          actorUserId: actor.userId,
          actorName: actor.fullName,
          action: a.isNew ? "parent.account_created" : "parent.group_added",
          summary: a.isNew ? `Made a parent account for ${a.fullName}` : `Added ${a.fullName} to Parent (guardian on record)`,
          recordType: "user",
          recordId: a.id,
          recordLabel: a.email,
        })),
      );
      const created = changed.filter((a) => a.isNew).length;
      return { created, joined: changed.length - created };
    },
    db,
  );
}

// Rows per insert or lookup, well under Postgres's limit on query parameters.
const CHUNK = 500;
function chunks<T>(list: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < list.length; i += size) out.push(list.slice(i, i + size));
  return out;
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
