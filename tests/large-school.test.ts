// Large schools (owner's question: 12,000 pupils and 5,000 staff in one school). The lists that
// used to load everyone now show one page; "Invite everyone waiting" only queues and the regular
// job sends a batch each run; parent accounts are made in bulk. The timings at full size are in
// tests/load/load-large.test.ts; these tests check the rules on a small school.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { and, eq, inArray, isNotNull } from "drizzle-orm";
import { auditLog, userGroups, users } from "@/db/schema";
import { withSchool } from "@/db/tenant";
import { devOutbox } from "@/features/email/send";
import type { Actor } from "@/features/permissions/actor";
import { runImport } from "@/features/pupils/import";
import { createClass } from "@/features/setup/classes";
import { createStaff, linkableUsers, listStaff, STAFF_PAGE_SIZE } from "@/features/staff/service";
import { nextFreeUsername } from "@/features/users/usernames";
import { addGuardianAccounts, GROUP_MEMBERS_SHOWN, inviteAllWaiting, listGroups, listUsers, sendQueuedInvitations, USERS_PAGE_SIZE } from "@/features/users/service";
import { toCsv } from "@/lib/csv";
import { actorFor, createSchool, createUser, groupId } from "./helpers/fixtures";
import { createTestDatabase, type TestDatabase } from "./helpers/test-database";

const HEADER = ["admission_number", "first_name", "last_name", "date_of_birth", "gender", "class", "arm", "admission_date", "home_address", "guardian_name", "guardian_relationship", "guardian_phone", "guardian_email", "guardian2_name", "guardian2_relationship", "guardian2_phone", "guardian2_email"];
const TEACHERS = 60;

describe("large schools", () => {
  let t: TestDatabase;
  let school: string;
  let other: string;
  let admin: Actor;
  let office: Actor;
  let otherAdmin: Actor;

  beforeAll(async () => {
    t = await createTestDatabase();
    school = (await createSchool(t.db, "big")).id;
    other = (await createSchool(t.db, "big-other")).id;
    admin = await actorFor(t.db, await createUser(t.db, school, { email: "admin@big.ng", name: "Ada Admin", groups: ["administrator"] }));
    office = await actorFor(t.db, await createUser(t.db, school, { email: "office@big.ng", name: "Office", groups: ["administration"] }));
    otherAdmin = await actorFor(t.db, await createUser(t.db, other, { email: "admin@other.ng", groups: ["administrator"] }));
    for (let i = 0; i < TEACHERS; i++) {
      const n = String(i).padStart(2, "0");
      await createUser(t.db, school, { email: `teacher${n}@big.ng`, name: `Teacher ${n}`, groups: ["subject_teacher"], status: "invited" });
    }
  }, 300_000);

  afterAll(async () => {
    await t?.drop();
  });

  describe("the Users list", () => {
    it("shows 50 people per page, with the totals for 'Showing x to y of z'", async () => {
      const first = await listUsers(admin, {}, t.db);
      const everyone = TEACHERS + 2;
      expect(first.rows).toHaveLength(USERS_PAGE_SIZE);
      expect(first).toMatchObject({ total: everyone, everyone, page: 1, pageCount: 2 });
      const second = await listUsers(admin, { page: 2 }, t.db);
      expect(second.rows).toHaveLength(everyone - USERS_PAGE_SIZE);
      const ids = new Set(first.rows.map((r) => r.id));
      expect(second.rows.some((r) => ids.has(r.id))).toBe(false);
      // A page past the end shows the last page.
      expect((await listUsers(admin, { page: 99 }, t.db)).page).toBe(2);
    });

    it("searches and filters by group across every page, not only the one shown", async () => {
      const search = await listUsers(admin, { search: "Teacher 5" }, t.db);
      expect(search.total).toBe(10);
      expect(search.everyone).toBe(TEACHERS + 2);
      const group = await listUsers(admin, { groupKey: "subject_teacher" }, t.db);
      expect(group.total).toBe(TEACHERS);
      expect(group.pageCount).toBe(2);
    });

    it("never shows another school's people", async () => {
      const list = await listUsers(otherAdmin, {}, t.db);
      expect(list.rows.map((r) => r.email)).toEqual(["admin@other.ng"]);
      expect(list.everyone).toBe(1);
    });
  });

  it("the Groups page counts everyone in a group and lists the first few by name", async () => {
    const teachers = (await listGroups(admin, t.db)).find((g) => g.key === "subject_teacher")!;
    expect(teachers.memberCount).toBe(TEACHERS);
    expect(teachers.members).toHaveLength(GROUP_MEMBERS_SHOWN);
    expect(teachers.members[0].fullName).toBe("Teacher 00");
    expect(teachers.members.at(-1)!.fullName).toBe(`Teacher ${String(GROUP_MEMBERS_SHOWN - 1).padStart(2, "0")}`);
  });

  it("the staff list shows 50 per page, searches, and still counts every current member", async () => {
    for (let i = 0; i < 55; i++) {
      await createStaff(office, { fullName: `Staff ${String(i).padStart(2, "0")}`, category: i < 50 ? "teaching" : "drivers_support", position: i === 7 ? "Head of Science" : "Teacher", phone: "", email: "", status: i === 54 ? "left" : "active", userId: "" }, t.db);
    }
    const first = await listStaff(office, {}, t.db);
    expect(first.rows).toHaveLength(STAFF_PAGE_SIZE);
    expect(first).toMatchObject({ matching: 55, total: 54, page: 1, pageCount: 2 });
    expect(first.counts.teaching).toBe(50);
    expect(first.counts.drivers_support).toBe(4);
    expect((await listStaff(office, { page: 2 }, t.db)).rows).toHaveLength(5);
    expect((await listStaff(office, { search: "science" }, t.db)).rows.map((s) => s.fullName)).toEqual(["Staff 07"]);
    expect((await listStaff(office, { category: "drivers_support" }, t.db)).matching).toBe(5);
  });

  describe("parent accounts and invitations in bulk", () => {
    it("picks the next free username without asking the database each time", () => {
      expect(nextFreeUsername("grace", new Set())).toBe("grace");
      expect(nextFreeUsername("grace", new Set(["grace", "grace2"]))).toBe("grace3");
    });

    it("makes every guardian's account at once: unique usernames, disabled left alone, audited, once", async () => {
      await createClass(admin, { name: "Primary 1", level: "primary", arms: ["A"] }, t.db);
      // Someone already uses the username "grace", so the two Graces get grace2 and grace3.
      await t.db.insert(users).values({ schoolId: school, email: "grace@staff.ng", username: "grace", fullName: "Grace Staff", status: "active" });
      await createUser(t.db, school, { email: "gone@big.ng", groups: ["subject_teacher"], status: "disabled" });
      const emails = ["grace@one.ng", "grace@two.ng", "gone@big.ng", "teacher00@big.ng", ...Array.from({ length: 26 }, (_, i) => `parent${i}@big.ng`)];
      const rows = emails.map((email, i) => ["", `Child${i}`, "Big", "14/03/2018", i % 2 ? "Male" : "Female", "Primary 1", "A", "12/09/2024", "", `Guardian ${i}`, "Mother", `0803111${String(1000 + i)}`, email, "", "", "", ""]);
      expect((await runImport(admin, toCsv([HEADER, ...rows]), "big.csv", t.db)).imported).toBe(emails.length);

      const made = await addGuardianAccounts(admin, t.db);
      expect(made).toEqual({ created: 28, joined: 1 });
      const graces = await t.db.select({ email: users.email, username: users.username }).from(users).where(inArray(users.email, ["grace@one.ng", "grace@two.ng"]));
      expect(graces.map((g) => g.username).sort()).toEqual(["grace2", "grace3"]);

      const parent = await groupId(t.db, school, "parent");
      const [gone] = await t.db.select().from(users).where(eq(users.email, "gone@big.ng"));
      expect(await t.db.select().from(userGroups).where(and(eq(userGroups.userId, gone.id), eq(userGroups.groupId, parent)))).toHaveLength(0);
      const [teacher] = await t.db.select().from(users).where(eq(users.email, "teacher00@big.ng"));
      expect(await t.db.select().from(userGroups).where(and(eq(userGroups.userId, teacher.id), eq(userGroups.groupId, parent)))).toHaveLength(1);

      const audits = await withSchool(school, (tx) => tx.select().from(auditLog).where(inArray(auditLog.action, ["parent.account_created", "parent.group_added"])), t.db);
      expect(audits).toHaveLength(29);
      expect(audits.every((a) => a.actorUserId === admin.userId)).toBe(true);
      // Pressing it again changes nothing.
      expect(await addGuardianAccounts(admin, t.db)).toEqual({ created: 0, joined: 0 });
    });

    it("leaves parent-only accounts out of the staff record's sign-in choice", async () => {
      const choices = (await linkableUsers(office, null, t.db)).map((u) => u.email);
      expect(choices).not.toContain("parent0@big.ng");
      // A teacher who is also a parent is still offered.
      expect(choices).toContain("teacher00@big.ng");
    });

    it("queues invitations in one click and sends them a batch at a time, school by school", async () => {
      const waiting = (await listUsers(admin, {}, t.db)).everyone;
      const { queued } = await inviteAllWaiting(admin, t.db);
      // Everyone invited but not yet sent a link: 60 teachers and 28 new parents.
      expect(queued).toBe(TEACHERS + 28);
      expect(waiting).toBeGreaterThan(queued);
      expect((await listUsers(admin, {}, t.db)).invitesQueued).toBe(queued);
      const queuedAudit = await withSchool(school, (tx) => tx.select().from(auditLog).where(eq(auditLog.action, "auth.invitations_queued")), t.db);
      expect(queuedAudit).toHaveLength(1);

      // The other school's queue is its own.
      await createUser(t.db, other, { email: "waiting@other.ng", status: "invited" });
      expect((await inviteAllWaiting(otherAdmin, t.db)).queued).toBe(1);

      const before = devOutbox().length;
      expect(await sendQueuedInvitations(school, new Date(), t.db, 10)).toEqual({ sent: 10, failed: 0 });
      expect(devOutbox().length - before).toBe(10);
      expect((await listUsers(admin, {}, t.db)).invitesQueued).toBe(queued - 10);
      const [stillWaiting] = await t.db.select().from(users).where(eq(users.email, "waiting@other.ng"));
      expect(stillWaiting.inviteQueuedAt).not.toBeNull();

      // Someone disabled while waiting gets nothing and leaves the queue.
      const [next] = await withSchool(school, (tx) => tx.select().from(users).where(isNotNull(users.inviteQueuedAt)).orderBy(users.inviteQueuedAt, users.id).limit(1), t.db);
      await t.db.update(users).set({ status: "disabled" }).where(eq(users.id, next.id));
      const mailed = devOutbox().length;
      expect(await sendQueuedInvitations(school, new Date(), t.db, 1)).toEqual({ sent: 0, failed: 1 });
      expect(devOutbox().length).toBe(mailed);
      const [disabled] = await t.db.select().from(users).where(eq(users.id, next.id));
      expect(disabled.inviteQueuedAt).toBeNull();

      // The rest go out; pressing the button again queues nobody (their links work).
      expect((await sendQueuedInvitations(school, new Date(), t.db)).sent).toBe(queued - 11);
      expect((await listUsers(admin, {}, t.db)).invitesQueued).toBe(0);
      expect((await inviteAllWaiting(admin, t.db)).queued).toBe(0);
    });
  });
});
