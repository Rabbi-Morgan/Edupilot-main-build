// Sign-in with passwords (replaces the emailed link and code): invitations, setting a password,
// identifiers, lockout, forgot / reset, change password, and what the Administrator can see.
// The old checks carry over: a link works once, expires, is not used up by opening it,
// unknown or disabled accounts get no email, and too many attempts are blocked and audited.
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { and, eq, isNull } from "drizzle-orm";
import { accountLinks, auditLog, classArms, groups, pupils, sessions, userPasswords, users } from "@/db/schema";
import { withSchool } from "@/db/tenant";
import { findOpenLink, requestPasswordReset, spendPasswordLink } from "@/features/auth/account-links";
import { identifierKind, usernameFromEmail, usernameProblem } from "@/features/auth/identifiers";
import { changeMyPassword } from "@/features/auth/my-password";
import { hashPassword, passwordProblem, verifyPassword } from "@/features/auth/password";
import { createSession, findSession } from "@/features/auth/sessions";
import { LOCK_MINUTES, MAX_FAILED_SIGN_INS, signInWithPassword } from "@/features/auth/sign-in";
import { devOutbox } from "@/features/email/send";
import { hit, LIMITS } from "@/features/operations/rate-limit";
import { ForbiddenError, type Actor } from "@/features/permissions/actor";
import { createPupil } from "@/features/pupils/pupils";
import { createClass } from "@/features/setup/classes";
import { accountStatus } from "@/features/users/account-status";
import { addGuardianAccounts, getUser, inviteAllWaiting, inviteUser, listUsers, sendInvitation, sendQueuedInvitations } from "@/features/users/service";
import { InputError } from "@/lib/input-error";
import { actorFor, createSchool, createUser } from "./helpers/fixtures";
import { createTestDatabase, type TestDatabase } from "./helpers/test-database";

const GOOD = "a calm blue river morning";
const MINUTE = 60_000;

// The token in the newest email to this address.
function tokenFor(email: string): string {
  const mail = devOutbox().find((m) => m.to === email);
  if (!mail) throw new Error(`no email to ${email}`);
  return /token=([A-Za-z0-9_-]+)/.exec(mail.text)![1];
}
const later = (minutes: number) => new Date(Date.now() + minutes * MINUTE);

describe("rules (no database)", () => {
  it("passwords: at least 10 characters, not common, not your own name; no other rules", () => {
    expect(passwordProblem("short")).toMatch(/10 characters/);
    expect(passwordProblem("1234567890")).toMatch(/easy to guess/);
    expect(passwordProblem("password1234")).toMatch(/easy to guess/);
    expect(passwordProblem("Welcome@2026")).toMatch(/easy to guess/);
    expect(passwordProblem("qwertyuiop")).toMatch(/easy to guess/);
    expect(passwordProblem("aaaaaaaaaaaa")).toMatch(/easy to guess/);
    expect(passwordProblem("grace.adeyemi", { username: "grace.adeyemi" })).toMatch(/easy to guess/);
    expect(passwordProblem("all lower case words")).toBeNull();
    expect(passwordProblem(GOOD)).toBeNull();
  });

  it("hashes with argon2id, never the plain password, and checks it", async () => {
    const hash = await hashPassword(GOOD);
    expect(hash.startsWith("$argon2id$v=19$m=19456,t=2,p=1$")).toBe(true);
    expect(hash).not.toContain(GOOD);
    expect(await verifyPassword(GOOD, hash)).toBe(true);
    expect(await verifyPassword("a calm blue river evening", hash)).toBe(false);
    expect(await hashPassword(GOOD)).not.toBe(hash); // a new salt each time
  });

  it("identifiers and usernames", () => {
    expect(identifierKind("Grace@T.ng")).toBe("email");
    expect(identifierKind("WIS/2022/0001")).toBe("username-or-school-id");
    expect(identifierKind("  ")).toBe("empty");
    expect(usernameProblem("grace.a")).toBeNull();
    expect(usernameProblem("gr")).not.toBeNull();
    expect(usernameProblem("grace@t")).not.toBeNull();
    expect(usernameFromEmail("Mrs.O'Kafor+x@example.com")).toBe("mrs.okaforx");
    expect(usernameFromEmail("a@b.ng")).toBe("a.user");
  });

  it("account status for the Administrator", () => {
    const now = new Date("2026-12-10T10:00:00Z");
    const soon = new Date("2026-12-20T10:00:00Z");
    const past = new Date("2026-12-01T10:00:00Z");
    expect(accountStatus({ status: "active", lockedUntil: null }, null, now)).toBe("Active");
    expect(accountStatus({ status: "active", lockedUntil: soon }, null, now)).toBe("Locked");
    expect(accountStatus({ status: "active", lockedUntil: past }, null, now)).toBe("Active");
    expect(accountStatus({ status: "invited", lockedUntil: null }, null, now)).toBe("Not invited yet");
    expect(accountStatus({ status: "invited", lockedUntil: null }, { expiresAt: soon, usedAt: null, revokedAt: null }, now)).toBe("Invited");
    expect(accountStatus({ status: "invited", lockedUntil: null }, { expiresAt: past, usedAt: null, revokedAt: null }, now)).toBe("Invitation expired");
    expect(accountStatus({ status: "disabled", lockedUntil: null }, null, now)).toBe("Disabled");
  });
});

describe("password sign-in", () => {
  let t: TestDatabase;
  let schoolId: string;
  let admin: Actor;
  let teacher: Actor;
  let schoolIdOfPupil: string;
  let staffGroup: string[];

  // Invites someone and sets their password through the real invitation page steps.
  async function activate(userId: string, email: string, password = GOOD) {
    await sendInvitation(admin, userId, t.db);
    const result = await spendPasswordLink(t.db, { token: tokenFor(email), kind: "invitation", password, confirm: password }, null);
    if (!result.ok) throw new Error("could not activate");
    return result;
  }

  beforeAll(async () => {
    t = await createTestDatabase();
    schoolId = (await createSchool(t.db, "signin")).id;
    admin = await actorFor(t.db, await createUser(t.db, schoolId, { email: "admin@t.ng", name: "Ada Admin", groups: ["administrator"] }));
    teacher = await actorFor(t.db, await createUser(t.db, schoolId, { email: "teach@t.ng", groups: ["class_teacher"] }));
    await createUser(t.db, schoolId, { email: "off@t.ng", status: "disabled" });
    staffGroup = (await withSchool(schoolId, (tx) => tx.select({ id: groups.id }).from(groups).where(eq(groups.key, "class_teacher")), t.db)).map((g) => g.id);

    // A pupil whose guardian has an email, for signing in with the child's School ID.
    const classId = (await createClass(admin, { name: "Primary 2", level: "primary", arms: ["A"] }, t.db)).id;
    const [arm] = await withSchool(schoolId, (tx) => tx.select().from(classArms).where(eq(classArms.classId, classId)), t.db);
    const pupilId = (
      await createPupil(
        admin,
        { firstName: "Tobi", lastName: "Okafor", dateOfBirth: "2018-03-14", gender: "male", classArmId: arm.id, admissionDate: "", homeAddress: "", guardian: { fullName: "Mrs Okafor", relationship: "Mother", phone: "08035550142", email: "okafor@example.com" } },
        t.db,
      )
    ).id;
    [{ n: schoolIdOfPupil }] = await withSchool(schoolId, (tx) => tx.select({ n: pupils.admissionNumber }).from(pupils).where(eq(pupils.id, pupilId)), t.db);
  }, 300_000);

  beforeEach(() => {
    devOutbox().length = 0;
  });

  afterAll(async () => {
    await t?.drop();
  });

  describe("invitations", () => {
    it("only an Administrator can add people and send invitations", async () => {
      await expect(inviteUser(teacher, { fullName: "X", email: "x@t.ng", groupIds: [] }, t.db)).rejects.toThrow(ForbiddenError);
      await expect(sendInvitation(teacher, admin.userId, t.db)).rejects.toThrow(ForbiddenError);
      await expect(inviteAllWaiting(teacher, t.db)).rejects.toThrow(ForbiddenError);
    });

    it("a valid invitation: opening it uses nothing up; setting a password activates and signs in", async () => {
      const { id } = await inviteUser(admin, { fullName: "Grace Adeyemi", email: "Grace@T.ng", username: "Grace.A", groupIds: staffGroup }, t.db);
      expect((await getUser(admin, id, t.db))!.account).toBe("Invited");
      const token = tokenFor("grace@t.ng");
      expect(devOutbox()[0].text).toContain("grace.a");

      // A mail scanner or the person opening the page (a GET) many times: still usable.
      for (let i = 0; i < 3; i++) expect(await findOpenLink(t.db, token, "invitation")).toMatchObject({ username: "grace.a" });
      const [link] = await withSchool(schoolId, (tx) => tx.select().from(accountLinks).where(eq(accountLinks.userId, id)), t.db);
      expect(link.usedAt).toBeNull();
      expect(link.tokenHash).not.toContain(token); // only the hash is stored

      // A weak password is refused and does not use the link up either.
      await expect(spendPasswordLink(t.db, { token, kind: "invitation", password: "password1234", confirm: "password1234" }, null)).rejects.toThrow(InputError);
      await expect(spendPasswordLink(t.db, { token, kind: "invitation", password: GOOD, confirm: GOOD + "x" }, null)).rejects.toThrow(InputError);

      const result = await spendPasswordLink(t.db, { token, kind: "invitation", password: GOOD, confirm: GOOD }, "Mozilla/5.0 (Windows NT 10.0) Chrome/120");
      expect(result.ok).toBe(true);
      if (!result.ok) return;
      expect(await findSession(t.db, result.sessionToken)).toMatchObject({ fullName: "Grace Adeyemi", schoolId });
      expect((await getUser(admin, id, t.db))!.account).toBe("Active");
      const accepted = await t.db.select().from(auditLog).where(and(eq(auditLog.action, "auth.invitation_accepted"), eq(auditLog.recordId, id)));
      expect(accepted).toHaveLength(1);
      const sent = await t.db.select().from(auditLog).where(and(eq(auditLog.action, "auth.invitation_sent"), eq(auditLog.recordId, id)));
      expect(sent[0].actorName).toBe("Ada Admin");
    });

    it("a used invitation does not work again", async () => {
      const { id } = await inviteUser(admin, { fullName: "Reuse Me", email: "reuse@t.ng", groupIds: staffGroup }, t.db);
      const token = tokenFor("reuse@t.ng");
      expect((await spendPasswordLink(t.db, { token, kind: "invitation", password: GOOD, confirm: GOOD }, null)).ok).toBe(true);
      expect(await findOpenLink(t.db, token, "invitation")).toBeNull();
      expect(await spendPasswordLink(t.db, { token, kind: "invitation", password: GOOD, confirm: GOOD }, null)).toEqual({ ok: false, reason: "invalid" });
      // Someone with a password cannot be invited again (they use Forgot password).
      await expect(sendInvitation(admin, id, t.db)).rejects.toThrow(/already set a password/);
    });

    it("an expired invitation does not work; the Administrator sees it and resends; the new link replaces the old", async () => {
      const { id } = await inviteUser(admin, { fullName: "Late Comer", email: "late@t.ng", groupIds: staffGroup }, t.db);
      const first = tokenFor("late@t.ng");
      const in31Days = later(31 * 24 * 60);
      expect(await findOpenLink(t.db, first, "invitation", in31Days)).toBeNull();
      expect(await spendPasswordLink(t.db, { token: first, kind: "invitation", password: GOOD, confirm: GOOD }, null, in31Days)).toEqual({ ok: false, reason: "invalid" });
      await withSchool(schoolId, (tx) => tx.update(accountLinks).set({ expiresAt: new Date(Date.now() - 1000) }).where(eq(accountLinks.userId, id)), t.db);
      expect((await getUser(admin, id, t.db))!.account).toBe("Invitation expired");

      devOutbox().length = 0;
      await sendInvitation(admin, id, t.db);
      const second = tokenFor("late@t.ng");
      expect(second).not.toBe(first);
      expect((await getUser(admin, id, t.db))!.account).toBe("Invited");

      // Sending again cancels the previous link even before it expires.
      devOutbox().length = 0;
      await sendInvitation(admin, id, t.db);
      const third = tokenFor("late@t.ng");
      expect(await findOpenLink(t.db, second, "invitation")).toBeNull();
      expect(await findOpenLink(t.db, third, "invitation")).not.toBeNull();
    });

    it("invites everyone waiting, and makes invited parent accounts for guardians", async () => {
      const made = await addGuardianAccounts(admin, t.db);
      expect(made.created).toBeGreaterThanOrEqual(1);
      const [mum] = await t.db.select().from(users).where(eq(users.email, "okafor@example.com"));
      expect(mum).toMatchObject({ status: "invited", username: "okafor" });
      // The click only queues; the regular job sends them (thousands would not fit in one click).
      const { queued } = await inviteAllWaiting(admin, t.db);
      expect(queued).toBeGreaterThanOrEqual(1);
      expect(devOutbox().some((m) => m.to === "okafor@example.com")).toBe(false);
      // Pressing again before the job runs queues nobody twice.
      expect((await inviteAllWaiting(admin, t.db)).queued).toBe(0);
      const { sent } = await sendQueuedInvitations(schoolId, new Date(), t.db);
      expect(sent).toBe(queued);
      expect(devOutbox().some((m) => m.to === "okafor@example.com")).toBe(true);
      const [sentTo] = await t.db.select().from(users).where(eq(users.email, "okafor@example.com"));
      expect(sentTo.inviteQueuedAt).toBeNull();
      // Audited in the Administrator's name, as if they had pressed Send invitation.
      const audits = await t.db.select().from(auditLog).where(and(eq(auditLog.action, "auth.invitation_sent"), eq(auditLog.recordId, sentTo.id)));
      expect(audits).toHaveLength(1);
      expect(audits[0].actorUserId).toBe(admin.userId);
      // Nobody with a working invitation gets a second one.
      expect((await inviteAllWaiting(admin, t.db)).queued).toBe(0);
      expect((await sendQueuedInvitations(schoolId, new Date(), t.db)).sent).toBe(0);
    });
  });

  describe("signing in", () => {
    let parentId: string;

    beforeAll(async () => {
      const [mum] = await t.db.select().from(users).where(eq(users.email, "okafor@example.com"));
      parentId = mum.id;
      await activate(parentId, "okafor@example.com");
    });

    it("works with the username, the email or the child's School ID (any case)", async () => {
      for (const identifier of ["okafor", "OKAFOR@example.com", schoolIdOfPupil, schoolIdOfPupil.toLowerCase()]) {
        const result = await signInWithPassword(t.db, { identifier, password: GOOD }, null);
        expect(result.ok, identifier).toBe(true);
        if (result.ok) expect(result.userId).toBe(parentId);
      }
    });

    it("never says which part was wrong", async () => {
      const wrongPassword = await signInWithPassword(t.db, { identifier: "okafor", password: "not the right one" }, null);
      const unknownPerson = await signInWithPassword(t.db, { identifier: "nobody-here", password: GOOD }, null);
      const noPasswordYet = await signInWithPassword(t.db, { identifier: "off@t.ng", password: GOOD }, null);
      expect(wrongPassword).toEqual({ ok: false, reason: "invalid" });
      expect(unknownPerson).toEqual(wrongPassword);
      expect(noPasswordYet).toEqual(wrongPassword);
      await t.db.update(users).set({ failedSignIns: 0 }).where(eq(users.id, parentId));
    });

    it("locks the account for 15 minutes after 10 wrong passwords, audited; the right password waits too", async () => {
      for (let i = 0; i < MAX_FAILED_SIGN_INS; i++) await signInWithPassword(t.db, { identifier: "okafor", password: `wrong guess ${i}` }, null);
      expect((await getUser(admin, parentId, t.db))!.account).toBe("Locked");
      expect(await signInWithPassword(t.db, { identifier: "okafor", password: GOOD }, null)).toEqual({ ok: false, reason: "invalid" });
      const locked = await t.db.select().from(auditLog).where(and(eq(auditLog.action, "auth.locked"), eq(auditLog.recordId, parentId)));
      expect(locked).toHaveLength(1);
      expect(locked[0].result).toBe("blocked");
      expect((await signInWithPassword(t.db, { identifier: "okafor", password: GOOD }, null, later(LOCK_MINUTES + 1))).ok).toBe(true);
    });

    it("the same email and password at two schools asks which school", async () => {
      const otherSchool = (await createSchool(t.db, "signin-two")).id;
      const other = await createUser(t.db, otherSchool, { email: "okafor@example.com", status: "invited" });
      await t.db.insert(userPasswords).values({ userId: other.id, schoolId: otherSchool, hash: await hashPassword(GOOD) });
      await t.db.update(users).set({ status: "active" }).where(eq(users.id, other.id));
      const result = await signInWithPassword(t.db, { identifier: "okafor@example.com", password: GOOD }, null);
      expect(result).toMatchObject({ ok: false, reason: "choose" });
      if (result.ok || result.reason !== "choose") return;
      expect(result.schools.map((s) => s.id).sort()).toEqual([schoolId, otherSchool].sort());
      const chosen = await signInWithPassword(t.db, { identifier: "okafor@example.com", password: GOOD, schoolId: otherSchool }, null);
      expect(chosen.ok && chosen.schoolId).toBe(otherSchool);
    });
  });

  describe("forgot and reset password", () => {
    it("emails only real accounts with a password, and the answer is the same either way", async () => {
      expect(await requestPasswordReset(t.db, "nobody-here")).toBeUndefined();
      expect(await requestPasswordReset(t.db, "off@t.ng")).toBeUndefined(); // disabled
      expect(devOutbox()).toHaveLength(0);
      // The email matches her account at both schools: one reset email each.
      expect(await requestPasswordReset(t.db, "OKAFOR@example.com")).toBeUndefined();
      expect(devOutbox().filter((m) => m.to === "okafor@example.com")).toHaveLength(2);
    });

    it("a reset link expires after an hour and works once; resetting signs out every other device", async () => {
      const [mum] = await t.db.select().from(users).where(and(eq(users.email, "okafor@example.com"), eq(users.schoolId, schoolId)));
      const old = await createSession(t.db, { id: mum.id, schoolId }, "old phone");
      await requestPasswordReset(t.db, "okafor");
      const token = tokenFor("okafor@example.com");
      const NEW = "a new song for the evening";
      expect(await spendPasswordLink(t.db, { token, kind: "reset", password: NEW, confirm: NEW }, null, later(61))).toEqual({ ok: false, reason: "invalid" });

      const result = await spendPasswordLink(t.db, { token, kind: "reset", password: NEW, confirm: NEW }, null);
      expect(result.ok).toBe(true);
      expect(await findSession(t.db, old)).toBeNull();
      expect(await spendPasswordLink(t.db, { token, kind: "reset", password: NEW, confirm: NEW }, null)).toEqual({ ok: false, reason: "invalid" });
      expect((await signInWithPassword(t.db, { identifier: "okafor", password: NEW, schoolId }, null)).ok).toBe(true);
      expect(await t.db.select().from(auditLog).where(and(eq(auditLog.action, "auth.password_reset"), eq(auditLog.recordId, mum.id)))).toHaveLength(1);
    });

    it("limits reset emails per identifier (3 an hour)", async () => {
      const results = [];
      for (let i = 0; i < 4; i++) results.push(await hit(LIMITS.resetPerIdentifier, "limit-test-person", t.db));
      expect(results).toEqual([true, true, true, false]);
    });
  });

  describe("changing a password", () => {
    it("needs the current password and signs out every other device, not this one", async () => {
      const { id } = await inviteUser(admin, { fullName: "Change Me", email: "change@t.ng", groupIds: staffGroup }, t.db);
      const here = await activate(id, "change@t.ng");
      const [{ id: hereId }] = await t.db.select({ id: sessions.id }).from(sessions).where(and(eq(sessions.userId, id), isNull(sessions.revokedAt)));
      const elsewhere = await createSession(t.db, { id, schoolId }, "tablet");
      const me = await actorFor(t.db, { id, schoolId, fullName: "Change Me", email: "change@t.ng" }, hereId);

      await expect(changeMyPassword(me, { current: "not my password", next: "brand new and long", confirm: "brand new and long" }, t.db)).rejects.toThrow(InputError);
      const { otherSessionsEnded } = await changeMyPassword(me, { current: GOOD, next: "brand new and long", confirm: "brand new and long" }, t.db);
      expect(otherSessionsEnded).toBe(1);
      expect(await findSession(t.db, elsewhere)).toBeNull();
      expect(await findSession(t.db, here.sessionToken)).not.toBeNull();
      expect((await signInWithPassword(t.db, { identifier: "change@t.ng", password: GOOD }, null)).ok).toBe(false);
      expect((await signInWithPassword(t.db, { identifier: "change@t.ng", password: "brand new and long" }, null)).ok).toBe(true);
      expect(await t.db.select().from(auditLog).where(and(eq(auditLog.action, "auth.password_changed"), eq(auditLog.recordId, id)))).toHaveLength(1);
    });
  });

  describe("what the Administrator can see", () => {
    it("never a password: the app's database role cannot read user_passwords at all", async () => {
      await expect(withSchool(schoolId, (tx) => tx.select().from(userPasswords), t.db)).rejects.toThrow();
      const rows = (await listUsers(admin, {}, t.db)).rows;
      for (const row of rows) {
        expect(Object.keys(row)).not.toContain("hash");
        expect(Object.keys(row)).not.toContain("password");
        expect(JSON.stringify(row)).not.toContain("$argon2id$");
      }
      expect(rows.map((r) => r.account)).toEqual(expect.arrayContaining(["Active", "Disabled"]));
    });

    it("invitation records stay in their own school", async () => {
      const other = (await createSchool(t.db, "signin-iso")).id;
      const rows = await withSchool(other, (tx) => tx.select().from(accountLinks), t.db);
      expect(rows).toHaveLength(0);
      const mine = await withSchool(schoolId, (tx) => tx.select().from(accountLinks), t.db);
      expect(mine.length).toBeGreaterThan(0);
      expect(mine.every((r) => r.schoolId === schoolId)).toBe(true);
    });
  });
});
