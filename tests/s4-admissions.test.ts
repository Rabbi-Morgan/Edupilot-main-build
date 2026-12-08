// Admissions (S4): who may do what, the application rules, the public online form, and the
// acceptance check: an online application becomes an admitted pupil in the S3 records with
// no retyping. Also tenant isolation for the one new table, `applications`.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { desc, eq } from "drizzle-orm";
import { applications, auditLog, classArms, guardians, pupilSubjects, pupils, schoolProfiles } from "@/db/schema";
import { withSchool } from "@/db/tenant";
import {
  admitApplication,
  createApplication,
  declineApplication,
  getApplication,
  listApplications,
  reopenApplication,
  saveAssessment,
  scheduleTest,
  updateApplication,
} from "@/features/admissions/applications";
import type { ApplicationInput } from "@/features/admissions/input";
import { publicApplicationPage, submitOnlineApplication } from "@/features/admissions/public";
import { saveAdmissionSettings } from "@/features/admissions/settings";
import { ForbiddenError, type Actor } from "@/features/permissions/actor";
import { createPupil, getPupil, listPupils } from "@/features/pupils/pupils";
import { addSubject, createClass } from "@/features/setup/classes";
import { actorFor, createSchool, createUser } from "./helpers/fixtures";
import { createTestDatabase, type TestDatabase } from "./helpers/test-database";

const NO_ID = "00000000-0000-0000-0000-000000000000";

describe("admissions", () => {
  let t: TestDatabase;
  let school: string;
  let otherSchool: string;
  let admin: Actor;
  let registrar: Actor;
  let director: Actor;
  let teacher: Actor;
  let otherAdmin: Actor;
  let jss1: string;
  let jss1A: string;
  let otherClass: string;
  let slug: string;

  const input = (changes: Partial<ApplicationInput> = {}): ApplicationInput => ({
    firstName: "Yusuf",
    lastName: "Garba",
    dateOfBirth: "2015-06-02",
    gender: "male",
    classId: jss1,
    previousSchool: "Greenfield Primary, Lekki",
    homeAddress: "4 Admiralty Way, Lekki",
    guardianName: "Mr Sani Garba",
    guardianRelationship: "Father",
    guardianPhone: "0809 555 0176",
    guardianEmail: "sani@example.com",
    startDate: "2027-09-13",
    ...changes,
  });

  const lastAudit = async () =>
    (await withSchool(school, (tx) => tx.select().from(auditLog).orderBy(desc(auditLog.createdAt)).limit(1), t.db))[0];

  beforeAll(async () => {
    t = await createTestDatabase();
    slug = "s4-adm";
    school = (await createSchool(t.db, slug)).id;
    otherSchool = (await createSchool(t.db, "s4-other")).id;
    admin = await actorFor(t.db, await createUser(t.db, school, { email: "admin@t.ng", groups: ["administrator"] }));
    registrar = await actorFor(t.db, await createUser(t.db, school, { email: "reg@t.ng", groups: ["registrar"] }));
    director = await actorFor(t.db, await createUser(t.db, school, { email: "dir@t.ng", groups: ["director"] }));
    teacher = await actorFor(t.db, await createUser(t.db, school, { email: "teach@t.ng", groups: ["class_teacher"] }));
    otherAdmin = await actorFor(t.db, await createUser(t.db, otherSchool, { email: "other@t.ng", groups: ["administrator"] }));
    await withSchool(school, (tx) => tx.update(schoolProfiles).set({ shortName: "WIS" }), t.db);

    jss1 = (await createClass(admin, { name: "JSS 1", level: "junior_secondary", arms: ["A", "B"] }, t.db)).id;
    jss1A = (await withSchool(school, (tx) => tx.select().from(classArms).where(eq(classArms.classId, jss1)), t.db)).find(
      (a) => a.name === "A",
    )!.id;
    await addSubject(admin, { name: "Mathematics", level: "junior_secondary" }, t.db);
    otherClass = (await createClass(otherAdmin, { name: "JSS 1", level: "junior_secondary", arms: ["A"] }, t.db)).id;
    await createApplication(otherAdmin, input({ classId: otherClass }), t.db);
  }, 600_000);

  afterAll(async () => {
    await t?.drop();
  });

  describe("permissions are checked on the server", () => {
    const changes: [string, (a: Actor) => Promise<unknown>][] = [
      ["createApplication", (a) => createApplication(a, input(), t.db)],
      ["updateApplication", (a) => updateApplication(a, NO_ID, input(), t.db)],
      ["scheduleTest", (a) => scheduleTest(a, NO_ID, "2026-12-14T10:00", t.db)],
      ["saveAssessment", (a) => saveAssessment(a, NO_ID, { testResult: "", notes: "" }, t.db)],
      ["admitApplication", (a) => admitApplication(a, NO_ID, { classArmId: jss1A, admissionDate: "" }, t.db)],
      ["declineApplication", (a) => declineApplication(a, NO_ID, "", t.db)],
      ["reopenApplication", (a) => reopenApplication(a, NO_ID, t.db)],
    ];
    for (const [name, call] of changes) {
      it(`a Class teacher and the Director (view only) are refused ${name}`, async () => {
        await expect(call(teacher)).rejects.toThrow(ForbiddenError);
        await expect(call(director)).rejects.toThrow(ForbiddenError);
      });
    }

    it("a Class teacher cannot see applications; the Director can", async () => {
      await expect(listApplications(teacher, {}, t.db)).rejects.toThrow(ForbiddenError);
      await expect(getApplication(teacher, NO_ID, t.db)).rejects.toThrow(ForbiddenError);
      await expect(listApplications(director, {}, t.db)).resolves.toBeDefined();
    });

    it("only School setup managers switch the online form", async () => {
      await expect(saveAdmissionSettings(registrar, { open: true, intro: "" }, t.db)).rejects.toThrow(ForbiddenError);
    });
  });

  describe("registrar direct entry and the pipeline", () => {
    let id: string;

    it("the Registrar enters an application: APP-<year>-0001, Received, audited", async () => {
      const created = await createApplication(registrar, input(), t.db);
      id = created.id;
      expect(created.reference).toBe(`APP-${new Date().getFullYear()}-0001`);
      const app = (await getApplication(registrar, id, t.db))!;
      expect(app.status).toBe("received");
      expect(app.source).toBe("office");
      expect(app.guardianPhone).toBe("08095550176");
      expect(app.className).toBe("JSS 1");
      expect(app.armChoices[0].ownClass).toBe(true);
      const entry = await lastAudit();
      expect(entry.action).toBe("application.created");
      expect(entry.actorUserId).toBe(registrar.userId);
    });

    it("refuses missing names, a future birthday, a bad phone and another school's class", async () => {
      await expect(createApplication(registrar, input({ lastName: " " }), t.db)).rejects.toThrow("first and last name");
      await expect(createApplication(registrar, input({ dateOfBirth: "2099-01-01" }), t.db)).rejects.toThrow("future");
      await expect(createApplication(registrar, input({ guardianPhone: "12" }), t.db)).rejects.toThrow("phone");
      await expect(createApplication(registrar, input({ classId: otherClass }), t.db)).rejects.toThrow("class you are applying for");
    });

    it("schedules the test, records the result and notes; each step audited old → new", async () => {
      await expect(scheduleTest(registrar, id, "next week", t.db)).rejects.toThrow("date and time");
      await scheduleTest(registrar, id, "2026-12-14T10:00", t.db);
      expect((await lastAudit()).action).toBe("application.test_scheduled");
      await saveAssessment(registrar, id, { testResult: "78 of 100 · English and Mathematics", notes: "Confident and well prepared." }, t.db);
      const entry = await lastAudit();
      expect(entry.action).toBe("application.assessment_saved");
      expect(entry.newValue).toMatchObject({ testResult: "78 of 100 · English and Mathematics" });
      const app = (await getApplication(registrar, id, t.db))!;
      expect(app.status).toBe("test_scheduled");
      expect(app.testAt?.getHours()).toBe(10);
    });

    it("lists by status with counts, and searches by reference", async () => {
      const list = await listApplications(director, { status: "test_scheduled" }, t.db);
      expect(list.rows.map((r) => r.id)).toEqual([id]);
      expect(list.counts.test_scheduled).toBe(1);
      const found = await listApplications(director, { search: "APP-" }, t.db);
      expect(found.total).toBeGreaterThan(0);
      // School B's application is not counted here.
      expect(found.rows.every((r) => r.className === "JSS 1")).toBe(true);
      expect(found.total).toBe(1);
    });

    it("admit creates the pupil, family, guardian and subjects in one go; a second admit is refused", async () => {
      const admitted = await admitApplication(registrar, id, { classArmId: jss1A, admissionDate: "" }, t.db);
      expect(admitted.admissionNumber).toBe("WIS/2027/0001");
      const pupil = (await getPupil(admin, admitted.pupilId, t.db))!;
      expect(`${pupil.firstName} ${pupil.lastName}`).toBe("Yusuf Garba");
      expect(pupil.dateOfBirth).toBe("2015-06-02");
      expect(pupil.className).toBe("JSS 1A");
      expect(pupil.homeAddress).toBe("4 Admiralty Way, Lekki");
      expect(pupil.guardians.map((g) => [g.fullName, g.phone, g.email, g.isPrimary])).toEqual([
        ["Mr Sani Garba", "08095550176", "sani@example.com", true],
      ]);
      const subjects = await withSchool(school, (tx) => tx.select().from(pupilSubjects).where(eq(pupilSubjects.pupilId, pupil.id)), t.db);
      expect(subjects).toHaveLength(1);

      const app = (await getApplication(registrar, id, t.db))!;
      expect(app.status).toBe("admitted");
      expect(app.pupil?.admissionNumber).toBe("WIS/2027/0001");
      expect((await lastAudit()).action).toBe("application.admitted");
      const pupilAudit = await withSchool(
        school,
        (tx) => tx.select().from(auditLog).where(eq(auditLog.action, "pupil.created")),
        t.db,
      );
      expect(pupilAudit[0].summary).toContain("from application");

      await expect(admitApplication(registrar, id, { classArmId: jss1A, admissionDate: "" }, t.db)).rejects.toThrow("already admitted");
      await expect(declineApplication(registrar, id, "", t.db)).rejects.toThrow("already admitted");
      await expect(updateApplication(registrar, id, input(), t.db)).rejects.toThrow("already admitted");
    });

    it("a sibling's application joins the existing family on admit", async () => {
      const sibling = await createApplication(registrar, input({ firstName: "Amina", dateOfBirth: "2017-01-20" }), t.db);
      expect((await getApplication(registrar, sibling.id, t.db))!.joinsFamily).toBe(true);
      const admitted = await admitApplication(admin, sibling.id, { classArmId: jss1A, admissionDate: "2027-09-13" }, t.db);
      const pupil = (await getPupil(admin, admitted.pupilId, t.db))!;
      expect(pupil.siblings.map((s) => s.name)).toContain("Yusuf Garba");
      const garbaGuardians = await withSchool(school, (tx) => tx.select().from(guardians).where(eq(guardians.phone, "08095550176")), t.db);
      expect(garbaGuardians).toHaveLength(1);
    });

    it("refuses to admit a child who is already a pupil (same name and birthday)", async () => {
      await createPupil(
        admin,
        {
          firstName: "Tola",
          lastName: "Ade",
          dateOfBirth: "2014-03-03",
          gender: "female",
          classArmId: jss1A,
          admissionDate: "",
          homeAddress: "",
          guardian: { fullName: "Mrs Ade", relationship: "", phone: "08030001111", email: "" },
        },
        t.db,
      );
      const dup = await createApplication(registrar, input({ firstName: "tola", lastName: "ADE", dateOfBirth: "2014-03-03" }), t.db);
      expect((await getApplication(registrar, dup.id, t.db))!.existingPupil).not.toBeNull();
      await expect(admitApplication(registrar, dup.id, { classArmId: jss1A, admissionDate: "" }, t.db)).rejects.toThrow("already a pupil");
    });

    it("decline and reopen are audited; a declined application cannot be admitted", async () => {
      const app = await createApplication(registrar, input({ firstName: "Bisi", lastName: "Adewale", dateOfBirth: "2015-02-02" }), t.db);
      await declineApplication(registrar, app.id, "No place left in JSS 1", t.db);
      expect((await lastAudit()).action).toBe("application.declined");
      await expect(admitApplication(registrar, app.id, { classArmId: jss1A, admissionDate: "" }, t.db)).rejects.toThrow("declined");
      await reopenApplication(registrar, app.id, t.db);
      expect((await lastAudit()).action).toBe("application.reopened");
      expect((await getApplication(registrar, app.id, t.db))!.status).toBe("received");
    });

    it("corrects details on an open application, auditing only what changed", async () => {
      const app = await createApplication(registrar, input({ firstName: "Ifeoma", lastName: "Eze", dateOfBirth: "2013-05-05" }), t.db);
      await updateApplication(registrar, app.id, input({ firstName: "Ifeoma", lastName: "Eze", dateOfBirth: "2013-05-06" }), t.db);
      const entry = await lastAudit();
      expect(entry.action).toBe("application.updated");
      expect(entry.oldValue).toEqual({ dateOfBirth: "2013-05-05" });
      expect(entry.newValue).toEqual({ dateOfBirth: "2013-05-06" });
    });
  });

  describe("public online form", () => {
    it("is off by default and refuses applications", async () => {
      const page = (await publicApplicationPage(slug, t.db))!;
      expect(page.open).toBe(false);
      expect(page.school.name).toBe(`School ${slug}`);
      await expect(submitOnlineApplication(slug, input({ firstName: "Zainab" }), "", t.db)).rejects.toThrow("not taking online applications");
    });

    it("an unknown link finds nothing", async () => {
      expect(await publicApplicationPage("no-such-school", t.db)).toBeNull();
      expect(await publicApplicationPage("../../etc", t.db)).toBeNull();
      await expect(submitOnlineApplication("no-such-school", input(), "", t.db)).rejects.toThrow("not valid");
    });

    it("acceptance: online application → admitted pupil in S3 records, nothing retyped", async () => {
      await saveAdmissionSettings(admin, { open: true, intro: "Applications for September 2027 entry" }, t.db);
      expect((await lastAudit()).action).toBe("admissions.settings_changed");
      const page = (await publicApplicationPage(slug, t.db))!;
      expect(page.open).toBe(true);
      expect(page.classes.map((c) => c.name)).toEqual(["JSS 1"]);

      const online = input({
        firstName: "Zainab",
        lastName: "Lawal",
        dateOfBirth: "2016-09-09",
        gender: "female",
        guardianName: "Mrs Kemi Lawal",
        guardianRelationship: "Mother",
        guardianPhone: "+234 802 444 0199",
        guardianEmail: "kemi@example.com",
        homeAddress: "9 Bourdillon Road, Ikoyi",
      });
      const { reference } = await submitOnlineApplication(slug, online, "", t.db);
      expect(reference).toMatch(/^APP-\d{4}-\d{4}$/);

      const entry = await lastAudit();
      expect(entry.action).toBe("application.submitted");
      expect(entry.actorUserId).toBeNull();
      expect(entry.actorName).toBe("Mrs Kemi Lawal");
      expect(entry.source).toBe("Online application form");

      const [row] = await withSchool(school, (tx) => tx.select().from(applications).where(eq(applications.reference, reference)), t.db);
      expect(row.source).toBe("online");
      expect(row.status).toBe("received");
      await admitApplication(registrar, row.id, { classArmId: jss1A, admissionDate: "" }, t.db);

      const found = await listPupils(admin, { search: "Lawal" }, t.db);
      expect(found.rows).toHaveLength(1);
      const pupil = (await getPupil(admin, found.rows[0].id, t.db))!;
      expect(pupil.firstName).toBe("Zainab");
      expect(pupil.gender).toBe("female");
      expect(pupil.dateOfBirth).toBe("2016-09-09");
      expect(pupil.homeAddress).toBe("9 Bourdillon Road, Ikoyi");
      expect(pupil.admissionDate).toBe("2027-09-13");
      expect(pupil.guardians[0]).toMatchObject({ fullName: "Mrs Kemi Lawal", relationship: "Mother", phone: "08024440199", email: "kemi@example.com" });
    });

    it("a filled hidden field (a script) saves nothing", async () => {
      const before = await withSchool(school, (tx) => tx.select({ id: applications.id }).from(applications), t.db);
      const result = await submitOnlineApplication(slug, input({ firstName: "Spam" }), "http://spam.example", t.db);
      expect(result.reference).toBe("APP-RECEIVED");
      const after = await withSchool(school, (tx) => tx.select({ id: applications.id }).from(applications), t.db);
      expect(after).toHaveLength(before.length);
    });

    it("limits applications from one phone number per day", async () => {
      const phone = "0803 777 1234";
      for (let i = 0; i < 3; i++) {
        await submitOnlineApplication(slug, input({ firstName: `Child${i}`, guardianPhone: phone }), "", t.db);
      }
      await expect(submitOnlineApplication(slug, input({ firstName: "Child4", guardianPhone: phone }), "", t.db)).rejects.toThrow(
        "several applications",
      );
    });
  });

  describe("tenant isolation", () => {
    it("applications: each school sees only its own rows without any filter", async () => {
      const rows = await withSchool(school, (tx) => tx.select().from(applications), t.db);
      expect(rows.length).toBeGreaterThan(0);
      expect(rows.every((r) => r.schoolId === school)).toBe(true);
      const other = await withSchool(otherSchool, (tx) => tx.select().from(applications), t.db);
      expect(other).toHaveLength(1);
    });

    it("school B cannot read, admit or decline school A's application by id", async () => {
      const [app] = await withSchool(school, (tx) => tx.select().from(applications).where(eq(applications.status, "received")).limit(1), t.db);
      expect(await getApplication(otherAdmin, app.id, t.db)).toBeNull();
      await expect(admitApplication(otherAdmin, app.id, { classArmId: jss1A, admissionDate: "" }, t.db)).rejects.toThrow("no longer exists");
      await expect(declineApplication(otherAdmin, app.id, "", t.db)).rejects.toThrow("no longer exists");
      const [still] = await withSchool(school, (tx) => tx.select().from(applications).where(eq(applications.id, app.id)), t.db);
      expect(still.status).toBe("received");
      const theirPupils = await withSchool(otherSchool, (tx) => tx.select().from(pupils), t.db);
      expect(theirPupils).toHaveLength(0);
    });
  });
});
