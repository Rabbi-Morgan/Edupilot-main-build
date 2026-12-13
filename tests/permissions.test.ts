// Permission rules for S1. Each action is tried by an allowed group (works) and a
// disallowed group (refused on the server).
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { auditLog } from "@/db/schema";
import { withSchool } from "@/db/tenant";
import { createSession } from "@/features/auth/sessions";
import { listAudit } from "@/features/audit/list";
import { ForbiddenError, type Actor } from "@/features/permissions/actor";
import { getMatrix, resetPermissions, setGroupPermission } from "@/features/permissions/service";
import {
  getUser,
  inviteUser,
  listGroups,
  listUsers,
  setUserDisabled,
  setUserGroups,
} from "@/features/users/service";
import { actorFor, createSchool, createUser, groupId } from "./helpers/fixtures";
import { createTestDatabase, type TestDatabase } from "./helpers/test-database";

describe("groups and permissions", () => {
  let t: TestDatabase;
  let school: string;
  let otherSchool: string;
  let admin: Actor;
  let director: Actor;
  let parent: Actor;
  let teacherAndRegistrar: Actor;
  let teacherId: string;

  beforeAll(async () => {
    t = await createTestDatabase();
    school = (await createSchool(t.db, "perm")).id;
    otherSchool = (await createSchool(t.db, "perm-other")).id;
    admin = await actorFor(t.db, await createUser(t.db, school, { email: "admin@t.ng", groups: ["administrator"] }));
    director = await actorFor(t.db, await createUser(t.db, school, { email: "dir@t.ng", groups: ["director"] }));
    parent = await actorFor(t.db, await createUser(t.db, school, { email: "parent@t.ng", groups: ["parent"] }));
    const teacher = await createUser(t.db, school, {
      email: "teach@t.ng",
      groups: ["class_teacher", "registrar"],
    });
    teacherId = teacher.id;
    teacherAndRegistrar = await actorFor(t.db, teacher);
    await createUser(t.db, otherSchool, { email: "elsewhere@t.ng", groups: ["administrator"] });
  });

  afterAll(async () => {
    await t?.drop();
  });

  it("a person in two groups gets the union of both", () => {
    // class_teacher: pupils.view, attendance.take, scores.enter, calendar.staff (S5) ·
    // registrar: pupils.view, pupils.edit, admissions.view and .manage (S4), calendar.staff (S5)
    expect([...teacherAndRegistrar.permissions].sort()).toEqual(
      [
        "admissions.manage",
        "admissions.view",
        "attendance.take",
        "calendar.staff",
        "pupils.edit",
        "pupils.view",
        "scores.enter",
      ].sort(),
    );
  });

  it("a Parent is refused the user list and the audit log", async () => {
    await expect(listUsers(parent, {}, t.db)).rejects.toThrow(ForbiddenError);
    await expect(listAudit(parent, {}, t.db)).rejects.toThrow(ForbiddenError);
    await expect(getMatrix(parent, t.db)).rejects.toThrow(ForbiddenError);
  });

  it("the Director sees every person in every group, but only at their school", async () => {
    const people = (await listUsers(director, {}, t.db)).rows;
    expect(people.map((p) => p.email).sort()).toEqual(
      ["admin@t.ng", "dir@t.ng", "parent@t.ng", "teach@t.ng"].sort(),
    );
    const grouped = await listGroups(director, t.db);
    expect(grouped).toHaveLength(11);
    expect(grouped.find((g) => g.key === "registrar")!.members.map((m) => m.email)).toEqual(["teach@t.ng"]);
  });

  it("the Director cannot change groups (no 'Manage users and roles')", async () => {
    const gid = await groupId(t.db, school, "management");
    await expect(setUserGroups(director, teacherId, [gid], t.db)).rejects.toThrow(ForbiddenError);
  });

  it("the Administrator assigns groups, and the change is audited with old and new values", async () => {
    const ids = [await groupId(t.db, school, "class_teacher"), await groupId(t.db, school, "management")];
    await setUserGroups(admin, teacherId, ids, t.db);
    const user = await getUser(admin, teacherId, t.db);
    expect(user!.groups.map((g) => g.key).sort()).toEqual(["class_teacher", "management"]);

    const entries = await withSchool(
      school,
      (tx) => tx.select().from(auditLog).where(eq(auditLog.action, "user.groups_changed")),
      t.db,
    );
    expect(entries).toHaveLength(1);
    expect(entries[0].actorName).toBe(admin.fullName);
    expect(entries[0].oldValue).toEqual(["class_teacher", "registrar"]);
    expect(entries[0].newValue).toEqual(["class_teacher", "management"]);
  });

  it("group ids from another school are ignored", async () => {
    const foreign = await groupId(t.db, otherSchool, "director");
    const own = await groupId(t.db, school, "class_teacher");
    await setUserGroups(admin, teacherId, [own, foreign], t.db);
    const user = await getUser(admin, teacherId, t.db);
    expect(user!.groups.map((g) => g.key)).toEqual(["class_teacher"]);
  });

  it("the last Administrator cannot be removed or disabled", async () => {
    await expect(setUserGroups(admin, admin.userId, [], t.db)).rejects.toThrow("at least one Administrator");
    await expect(setUserDisabled(admin, admin.userId, true, t.db)).rejects.toThrow("your own account");
  });

  it("fee and payment permissions are locked", async () => {
    const gid = await groupId(t.db, school, "administrator");
    await expect(
      setGroupPermission(admin, { groupId: gid, permission: "fees.view", enabled: true }, t.db),
    ).rejects.toThrow("fixed");
  });

  it("the Administrator edits the matrix; the Director cannot; reset restores defaults", async () => {
    const parentGroup = await groupId(t.db, school, "parent");
    await expect(
      setGroupPermission(director, { groupId: parentGroup, permission: "pupils.view", enabled: true }, t.db),
    ).rejects.toThrow(ForbiddenError);

    await setGroupPermission(admin, { groupId: parentGroup, permission: "pupils.view", enabled: true }, t.db);
    let matrix = await getMatrix(admin, t.db);
    expect(matrix.granted.has(`${parentGroup}:pupils.view`)).toBe(true);

    await resetPermissions(admin, t.db);
    matrix = await getMatrix(admin, t.db);
    expect(matrix.granted.has(`${parentGroup}:pupils.view`)).toBe(false);
  });

  it("inviting a user creates them as invited, in the chosen groups", async () => {
    const gid = await groupId(t.db, school, "accountant");
    await expect(
      inviteUser(director, { fullName: "X", email: "x@t.ng", groupIds: [gid] }, t.db),
    ).rejects.toThrow(ForbiddenError);
    const { id } = await inviteUser(admin, { fullName: "Kunle Adebayo", email: "Kunle@T.ng", groupIds: [gid] }, t.db);
    const user = await getUser(admin, id, t.db);
    expect(user).toMatchObject({ email: "kunle@t.ng", status: "invited" });
    expect(user!.groups.map((g) => g.key)).toEqual(["accountant"]);
  });

  it("counts each person's signed-in devices, ignoring signed-out ones", async () => {
    // Regression: the Users table once showed 0 sessions for a signed-in person.
    const person = await getUser(admin, teacherId, t.db);
    const before = person!.activeSessions;
    await createSession(t.db, { id: teacherId, schoolId: school }, "test");
    await createSession(t.db, { id: teacherId, schoolId: school }, "test");
    const rows = (await listUsers(admin, { search: "teach@" }, t.db)).rows;
    expect(rows[0].activeSessions).toBe(before + 2);
    expect((await getUser(admin, teacherId, t.db))!.activeSessions).toBe(before + 2);
  });
});
