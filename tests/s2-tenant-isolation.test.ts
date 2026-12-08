// Every S2 table: school A's context never sees school B's rows, even with no filter,
// and cannot change school B's records by id.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { eq, sql } from "drizzle-orm";
import {
  academicSessions,
  classArms,
  classes,
  gradeBands,
  notificationSettings,
  rubricLevels,
  schoolProfiles,
  schools,
  subjects,
  terms,
} from "@/db/schema";
import { withSchool } from "@/db/tenant";
import type { Actor } from "@/features/permissions/actor";
import { addSubject, createClass, updateClass } from "@/features/setup/classes";
import { setNotificationSwitch } from "@/features/setup/notifications";
import { createSession, openTerm } from "@/features/setup/terms";
import { actorFor, createSchool, createUser } from "./helpers/fixtures";
import { createTestDatabase, type TestDatabase } from "./helpers/test-database";

const TERMS = [
  { opensOn: "2026-09-14", closesOn: "2026-12-18" },
  { opensOn: "2027-01-11", closesOn: "2027-04-01" },
  { opensOn: "2027-04-26", closesOn: "2027-07-23" },
];

describe("S2 tenant isolation", () => {
  let t: TestDatabase;
  let schoolA: string;
  let schoolB: string;
  let adminA: Actor;
  let classB: string;
  let termB: string;

  beforeAll(async () => {
    t = await createTestDatabase();
    schoolA = (await createSchool(t.db, "s2-iso-a")).id;
    schoolB = (await createSchool(t.db, "s2-iso-b")).id;
    adminA = await actorFor(t.db, await createUser(t.db, schoolA, { email: "a@test.ng", groups: ["administrator"] }));
    const adminB = await actorFor(t.db, await createUser(t.db, schoolB, { email: "b@test.ng", groups: ["administrator"] }));
    for (const admin of [adminA, adminB]) {
      await createSession(admin, { name: "2026/27", terms: TERMS }, t.db);
      const created = await createClass(admin, { name: "Primary 5", level: "primary", arms: ["A", "B"] }, t.db);
      if (admin === adminB) classB = created.id;
      await addSubject(admin, { name: "Mathematics", level: "primary" }, t.db);
      await setNotificationSwitch(admin, { type: "absence", enabled: false }, t.db);
    }
    termB = (await withSchool(schoolB, (tx) => tx.select().from(terms), t.db))[0].id;
    // Many round trips to the remote dev database; the default 120 s is too tight here.
  }, 300_000);

  afterAll(async () => {
    await t?.drop();
  });

  const tables = {
    schoolProfiles,
    academicSessions,
    terms,
    classes,
    classArms,
    subjects,
    gradeBands,
    rubricLevels,
    notificationSettings,
  };

  for (const [name, table] of Object.entries(tables)) {
    it(`${name}: school A sees only its own rows without any filter`, async () => {
      const rows = await withSchool(schoolA, (tx) => tx.select().from(table), t.db);
      expect(rows.length).toBeGreaterThan(0);
      expect(rows.every((r) => r.schoolId === schoolA)).toBe(true);
    });
  }

  it("school A cannot edit school B's class or open its term by id", async () => {
    await expect(
      updateClass(adminA, classB, { name: "Taken", level: "primary", arms: ["A"] }, t.db),
    ).rejects.toThrow("no longer exists");
    await expect(openTerm(adminA, termB, t.db)).rejects.toThrow("no longer exists");
    const [cls] = await withSchool(schoolB, (tx) => tx.select().from(classes).where(eq(classes.id, classB)), t.db);
    expect(cls.name).toBe("Primary 5");
  });

  it("school A can rename only itself", async () => {
    await withSchool(schoolA, (tx) => tx.execute(sql`update schools set name = 'Renamed'`), t.db);
    const rows = await t.db.select({ id: schools.id, name: schools.name }).from(schools);
    expect(rows.find((r) => r.id === schoolA)!.name).toBe("Renamed");
    expect(rows.find((r) => r.id === schoolB)!.name).not.toBe("Renamed");
  });

  it("the app cannot change a school's slug", async () => {
    await expect(
      withSchool(schoolA, (tx) => tx.execute(sql`update schools set slug = 'stolen'`), t.db),
    ).rejects.toThrow();
  });

  it("a new school gets a profile, default grade bands and rubric levels", async () => {
    const fresh = (await createSchool(t.db, "s2-fresh")).id;
    const [profile] = await withSchool(fresh, (tx) => tx.select().from(schoolProfiles), t.db);
    expect(profile.theme).toBe("indigo");
    const bands = await withSchool(fresh, (tx) => tx.select().from(gradeBands), t.db);
    expect(bands.map((b) => b.grade).sort()).toEqual(["A", "B", "C", "D", "E", "F"]);
    const rubric = await withSchool(fresh, (tx) => tx.select().from(rubricLevels), t.db);
    expect(rubric.sort((a, b) => a.position - b.position).map((r) => r.label)).toEqual(["Emerging", "Developing", "Secure", "Exceeding"]);
  });
});
