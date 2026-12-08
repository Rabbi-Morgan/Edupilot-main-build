// People records (S3): who may change them, the School ID format, families and their QR
// code, the CSV import (350 pupils, a bad row reported, three siblings sharing one QR),
// staff, teacher assignments, and the audit record each change leaves.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { desc, eq } from "drizzle-orm";
import { auditLog, classArms, families, guardians, pupils, schoolProfiles } from "@/db/schema";
import { withSchool } from "@/db/tenant";
import { ForbiddenError, type Actor } from "@/features/permissions/actor";
import { addGuardian, listFamilies, removeGuardian, updateGuardian } from "@/features/pupils/families";
import { checkImport, runImport } from "@/features/pupils/import";
import {
  createPupil,
  getPupil,
  listPupils,
  previewNextSchoolId,
  setPupilPhoto,
  setPupilStatus,
  setPupilSubjects,
  updatePupil,
  type PupilInput,
} from "@/features/pupils/pupils";
import { schoolIdPrefix } from "@/features/pupils/school-id";
import { addSubject, createClass, removeSubject, updateClass } from "@/features/setup/classes";
import { assignSubject, getAssignments, removeSubjectAssignment, setClassTeacherArms } from "@/features/staff/assignments";
import { createStaff, listStaff, updateStaff, type StaffInput } from "@/features/staff/service";
import { parseCsv, toCsv } from "@/lib/csv";
import { parseDate } from "@/lib/dates";
import { formatPhone, normalizePhone } from "@/lib/phone";
import { actorFor, createSchool, createUser } from "./helpers/fixtures";
import { createTestDatabase, type TestDatabase } from "./helpers/test-database";

const NO_ID = "00000000-0000-0000-0000-000000000000";
const JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0]);

const HEADER = [
  "admission_number", "first_name", "last_name", "date_of_birth", "gender", "class", "arm",
  "admission_date", "home_address", "guardian_name", "guardian_relationship", "guardian_phone", "guardian_email",
];

// 350 good pupils in Primary 4A/4B, then one row with a class the school does not have.
// The first three are siblings: same guardian phone, so one family and one QR.
function importFile() {
  const rows: string[][] = [HEADER];
  for (let i = 0; i < 350; i++) {
    const sibling = i < 3;
    rows.push([
      i === 10 ? "WIS/2022/0412" : "",
      `Child${i}`,
      sibling ? "Okafor" : `Family${i}`,
      `${String((i % 28) + 1).padStart(2, "0")}/03/2017`,
      i % 2 ? "Male" : "Female",
      "Primary 4",
      i % 2 ? "B" : "A",
      "14/09/2026",
      "7 Awolowo Road, Lagos",
      sibling ? "Mrs Adaeze Okafor" : `Guardian ${i}`,
      "Mother",
      sibling ? "0803 555 0142" : `0809${String(1_000_000 + i)}`,
      "",
    ]);
  }
  rows.push(["", "Bad", "Row", "01/01/2017", "Female", "Primary 9", "A", "", "", "Mr Row", "Father", "08031112222", ""]);
  return toCsv(rows);
}

describe("people records", () => {
  let t: TestDatabase;
  let school: string;
  let admin: Actor;
  let registrar: Actor;
  let director: Actor;
  let teacher: Actor;
  let parent: Actor;
  let arm4A: string;
  let arm5A: string;
  let maths4: string;
  let maths5: string;
  let firstPupil: { id: string; admissionNumber: string };

  const lastAudit = async () =>
    (await withSchool(school, (tx) => tx.select().from(auditLog).orderBy(desc(auditLog.createdAt)).limit(1), t.db))[0];

  const pupilInput = (changes: Partial<PupilInput> = {}): PupilInput => ({
    firstName: "Amina",
    lastName: "Bello",
    dateOfBirth: "2016-02-10",
    gender: "female",
    classArmId: arm4A,
    admissionDate: "2026-09-14",
    homeAddress: "3 Marina, Lagos",
    ...changes,
  });
  const staffInput = (changes: Partial<StaffInput> = {}): StaffInput => ({
    fullName: "Mrs Ngozi Eze",
    category: "teaching",
    position: "Class teacher",
    phone: "0803 555 0100",
    email: "ngozi@wis.test",
    status: "active",
    userId: "",
    ...changes,
  });

  beforeAll(async () => {
    t = await createTestDatabase();
    school = (await createSchool(t.db, "people")).id;
    await withSchool(school, (tx) => tx.update(schoolProfiles).set({ shortName: "WIS" }), t.db);
    admin = await actorFor(t.db, await createUser(t.db, school, { email: "admin@t.ng", groups: ["administrator"] }));
    registrar = await actorFor(t.db, await createUser(t.db, school, { email: "reg@t.ng", groups: ["registrar"] }));
    director = await actorFor(t.db, await createUser(t.db, school, { email: "dir@t.ng", groups: ["director"] }));
    teacher = await actorFor(t.db, await createUser(t.db, school, { email: "teach@t.ng", groups: ["class_teacher"] }));
    parent = await actorFor(t.db, await createUser(t.db, school, { email: "parent@t.ng", groups: ["parent"] }));

    const p4 = await createClass(admin, { name: "Primary 4", level: "primary", arms: ["A", "B"] }, t.db);
    const js1 = await createClass(admin, { name: "JSS 1", level: "junior_secondary", arms: ["A"] }, t.db);
    const arms = await withSchool(school, (tx) => tx.select().from(classArms), t.db);
    arm4A = arms.find((a) => a.classId === p4.id && a.name === "A")!.id;
    arm5A = arms.find((a) => a.classId === js1.id)!.id;
    maths4 = (await addSubject(admin, { name: "Mathematics", level: "primary" }, t.db)).id;
    await addSubject(admin, { name: "English", level: "primary" }, t.db);
    maths5 = (await addSubject(admin, { name: "Mathematics", level: "junior_secondary" }, t.db)).id;
  }, 300_000);

  afterAll(async () => {
    await t?.drop();
  });

  describe("permissions are checked on the server", () => {
    const refusedForTeacher: [string, (a: Actor) => Promise<unknown>][] = [
      ["createPupil", (a) => createPupil(a, { ...pupilInput(), guardian: { fullName: "X", relationship: "", phone: "08030000000", email: "" } }, t.db)],
      ["updatePupil", (a) => updatePupil(a, NO_ID, pupilInput(), t.db)],
      ["setPupilStatus", (a) => setPupilStatus(a, NO_ID, "withdrawn", t.db)],
      ["setPupilSubjects", (a) => setPupilSubjects(a, NO_ID, [], t.db)],
      ["setPupilPhoto", (a) => setPupilPhoto(a, NO_ID, JPEG, t.db)],
      ["addGuardian", (a) => addGuardian(a, NO_ID, { fullName: "X", relationship: "", phone: "08030000000", email: "" }, t.db)],
      ["updateGuardian", (a) => updateGuardian(a, NO_ID, { fullName: "X", relationship: "", phone: "08030000000", email: "", isPrimary: true }, t.db)],
      ["removeGuardian", (a) => removeGuardian(a, NO_ID, t.db)],
      ["checkImport", (a) => checkImport(a, importFile(), t.db)],
      ["runImport", (a) => runImport(a, importFile(), "x.csv", t.db)],
      ["listStaff", (a) => listStaff(a, {}, t.db)],
      ["createStaff", (a) => createStaff(a, staffInput(), t.db)],
      ["updateStaff", (a) => updateStaff(a, NO_ID, staffInput(), t.db)],
      ["getAssignments", (a) => getAssignments(a, t.db)],
      ["setClassTeacherArms", (a) => setClassTeacherArms(a, NO_ID, [], t.db)],
      ["assignSubject", (a) => assignSubject(a, { staffId: NO_ID, subjectId: NO_ID, armIds: [NO_ID] }, t.db)],
      ["removeSubjectAssignment", (a) => removeSubjectAssignment(a, NO_ID, t.db)],
    ];
    for (const [name, call] of refusedForTeacher) {
      it(`a Class teacher is refused ${name}`, async () => {
        await expect(call(teacher)).rejects.toThrow(ForbiddenError);
      });
    }

    it("a Parent cannot list pupils, open a pupil or list families", async () => {
      await expect(listPupils(parent, {}, t.db)).rejects.toThrow(ForbiddenError);
      await expect(getPupil(parent, NO_ID, t.db)).rejects.toThrow(ForbiddenError);
      await expect(listFamilies(parent, {}, t.db)).rejects.toThrow(ForbiddenError);
    });

    it("the Director can view pupils but not edit them, and manages staff", async () => {
      await expect(listPupils(director, {}, t.db)).resolves.toBeDefined();
      await expect(setPupilStatus(director, NO_ID, "withdrawn", t.db)).rejects.toThrow(ForbiddenError);
      await expect(listStaff(director, {}, t.db)).resolves.toBeDefined();
    });
  });

  describe("pupils and School IDs", () => {
    it("the Registrar adds a pupil: WIS/<year>/0001, a family with a QR, all level subjects", async () => {
      expect(await previewNextSchoolId(registrar, t.db)).toBe(`WIS/${new Date().getFullYear()}/0001`);
      firstPupil = await createPupil(
        registrar,
        { ...pupilInput(), guardian: { fullName: "Mr Musa Bello", relationship: "Father", phone: "+234 803 555 0199", email: "" } },
        t.db,
      );
      expect(firstPupil.admissionNumber).toBe("WIS/2026/0001");
      const pupil = (await getPupil(registrar, firstPupil.id, t.db))!;
      expect(pupil.guardians).toHaveLength(1);
      expect(pupil.guardians[0].phone).toBe("08035550199");
      expect(pupil.guardians[0].isPrimary).toBe(true);
      expect(pupil.subjects.filter((s) => s.taken).map((s) => s.name).sort()).toEqual(["English", "Mathematics"]);
      const entry = await lastAudit();
      expect(entry.action).toBe("pupil.created");
      expect(entry.recordId).toBe(firstPupil.id);
    });

    it("refuses a missing name, a future birthday and no class", async () => {
      const guardian = { fullName: "X", relationship: "", phone: "08030000001", email: "" };
      await expect(createPupil(admin, { ...pupilInput({ firstName: " " }), guardian }, t.db)).rejects.toThrow("first and last name");
      await expect(createPupil(admin, { ...pupilInput({ dateOfBirth: "2099-01-01" }), guardian }, t.db)).rejects.toThrow("future");
      await expect(createPupil(admin, { ...pupilInput({ classArmId: "" }), guardian }, t.db)).rejects.toThrow("Choose a class");
    });

    it("moving to another level resets the subjects; changes are audited old → new", async () => {
      await updatePupil(admin, firstPupil.id, pupilInput({ classArmId: arm5A }), t.db);
      const pupil = (await getPupil(admin, firstPupil.id, t.db))!;
      expect(pupil.subjects.filter((s) => s.taken).map((s) => s.id)).toEqual([maths5]);
      const entry = await lastAudit();
      expect(entry.action).toBe("pupil.updated");
      await updatePupil(admin, firstPupil.id, pupilInput(), t.db);
    });

    it("subjects can be narrowed to electives of the pupil's level only", async () => {
      await setPupilSubjects(admin, firstPupil.id, [maths4], t.db);
      expect((await getPupil(admin, firstPupil.id, t.db))!.subjects.filter((s) => s.taken).map((s) => s.id)).toEqual([maths4]);
      await expect(setPupilSubjects(admin, firstPupil.id, [maths5], t.db)).rejects.toThrow();
    });

    it("a photo must be a small JPG or PNG", async () => {
      await expect(setPupilPhoto(admin, firstPupil.id, Buffer.from("GIF89a"), t.db)).rejects.toThrow("JPG or PNG");
      await expect(setPupilPhoto(admin, firstPupil.id, Buffer.alloc(300 * 1024, 0xff), t.db)).rejects.toThrow("too large");
      await setPupilPhoto(admin, firstPupil.id, JPEG, t.db);
      expect((await getPupil(admin, firstPupil.id, t.db))!.hasPhoto).toBe(true);
      expect((await lastAudit()).action).toBe("pupil.photo_changed");
    });

    it("withdraw and reinstate are audited", async () => {
      await setPupilStatus(admin, firstPupil.id, "withdrawn", t.db);
      expect((await lastAudit()).action).toBe("pupil.withdrawn");
      await setPupilStatus(admin, firstPupil.id, "active", t.db);
      expect((await lastAudit()).action).toBe("pupil.reinstated");
    });

    it("an arm with pupils cannot be removed", async () => {
      const [p4] = await withSchool(school, (tx) => tx.select().from(classArms).where(eq(classArms.id, arm4A)), t.db);
      await expect(updateClass(admin, p4.classId, { name: "Primary 4", level: "primary", arms: ["B"] }, t.db)).rejects.toThrow(
        "still has pupils",
      );
    });
  });

  describe("guardians and families", () => {
    let familyId: string;

    it("a second guardian can be added and made primary; only one primary per family", async () => {
      familyId = (await withSchool(school, (tx) => tx.select().from(pupils).where(eq(pupils.id, firstPupil.id)), t.db))[0].familyId;
      await addGuardian(admin, familyId, { fullName: "Mrs Hauwa Bello", relationship: "Mother", phone: "08035550200", email: "" }, t.db);
      const added = (await withSchool(school, (tx) => tx.select().from(guardians).where(eq(guardians.phone, "08035550200")), t.db))[0];
      await updateGuardian(admin, added.id, { fullName: "Mrs Hauwa Bello", relationship: "Mother", phone: "08035550200", email: "", isPrimary: true }, t.db);
      const all = await withSchool(school, (tx) => tx.select().from(guardians).where(eq(guardians.familyId, familyId)), t.db);
      expect(all.filter((g) => g.isPrimary).map((g) => g.id)).toEqual([added.id]);
    });

    it("the last guardian cannot be removed; removing the primary promotes another", async () => {
      const all = await withSchool(school, (tx) => tx.select().from(guardians).where(eq(guardians.familyId, familyId)), t.db);
      const primary = all.find((g) => g.isPrimary)!;
      await removeGuardian(admin, primary.id, t.db);
      const left = await withSchool(school, (tx) => tx.select().from(guardians).where(eq(guardians.familyId, familyId)), t.db);
      expect(left).toHaveLength(1);
      expect(left[0].isPrimary).toBe(true);
      await expect(removeGuardian(admin, left[0].id, t.db)).rejects.toThrow("at least one guardian");
      expect((await lastAudit()).action).toBe("guardian.removed");
    });

    it("a pupil whose guardian phone is already known joins that family", async () => {
      const sibling = await createPupil(
        admin,
        { ...pupilInput({ firstName: "Sadiq", dateOfBirth: "2018-06-01" }), guardian: { fullName: "Mr Musa Bello", relationship: "Father", phone: "0803 555 0199", email: "" } },
        t.db,
      );
      expect(sibling.admissionNumber).toBe("WIS/2026/0002");
      const pupil = (await getPupil(admin, sibling.id, t.db))!;
      expect(pupil.siblings.map((s) => s.id)).toContain(firstPupil.id);
    });
  });

  describe("CSV import", () => {
    it("checking saves nothing and reports the bad row with its row number", async () => {
      const result = await checkImport(admin, importFile(), t.db);
      expect(result.total).toBe(351);
      expect(result.readyCount).toBe(350);
      expect(result.problems).toEqual([{ row: 352, pupil: "Bad Row", problem: "Class not found: Primary 9" }]);
      const errorReport = parseCsv(result.errorReport);
      expect(errorReport[0].at(-1)).toBe("problem");
      expect(errorReport[1][0]).toBe("352");
      const count = await withSchool(school, (tx) => tx.select({ id: pupils.id }).from(pupils), t.db);
      expect(count).toHaveLength(2);
    });

    it("imports 350 pupils; three siblings share one family and one QR", async () => {
      const result = await runImport(admin, importFile(), "wakefield.csv", t.db);
      expect(result.imported).toBe(350);
      expect(result.newFamilies).toBe(348);
      expect(result.problems).toHaveLength(1);

      const okafors = await withSchool(school, (tx) => tx.select().from(pupils).where(eq(pupils.lastName, "Okafor")), t.db);
      expect(okafors).toHaveLength(3);
      expect(new Set(okafors.map((p) => p.familyId)).size).toBe(1);
      const [family] = await listFamilies(admin, { familyIds: [okafors[0].familyId] }, t.db);
      expect(family.children).toHaveLength(3);
      expect(family.qrToken.length).toBeGreaterThan(15);
      const allFamilies = await withSchool(school, (tx) => tx.select({ qr: families.qrToken }).from(families), t.db);
      expect(new Set(allFamilies.map((f) => f.qr)).size).toBe(allFamilies.length);

      const entry = await lastAudit();
      expect(entry.action).toBe("pupils.imported");
      expect(entry.newValue).toMatchObject({ imported: 350, problems: 1 });
    }, 300_000);

    it("keeps imported IDs and carries numbering on from the highest", async () => {
      const kept = await withSchool(school, (tx) => tx.select().from(pupils).where(eq(pupils.admissionNumber, "WIS/2022/0412")), t.db);
      expect(kept).toHaveLength(1);
      // 349 imported rows had no ID: 0413 … 0761. The next pupil gets 0762.
      expect(await previewNextSchoolId(admin, t.db)).toMatch(/^WIS\/\d{4}\/0762$/);
    });

    it("importing the same file again finds duplicates, not new pupils", async () => {
      const result = await checkImport(admin, importFile(), t.db);
      expect(result.readyCount).toBe(0);
      expect(result.duplicates).toHaveLength(350);
      await expect(runImport(admin, importFile(), "again.csv", t.db)).rejects.toThrow("No rows are ready");
    }, 300_000);

    it("refuses a file without the required columns", async () => {
      await expect(checkImport(admin, "name,age\nTola,9", t.db)).rejects.toThrow("missing these columns");
    });

    it("the pupil list pages through all of them", async () => {
      const page = await listPupils(admin, {}, t.db);
      expect(page.total).toBe(352);
      expect(page.rows).toHaveLength(50);
      expect(page.pageCount).toBe(8);
    });
  });

  describe("staff and teacher assignments", () => {
    let teacherId: string;
    let gateId: string;

    it("Administration adds staff; a sign-in account can be linked only once", async () => {
      const office = await actorFor(t.db, await createUser(t.db, school, { email: "office@t.ng", groups: ["administration"] }));
      teacherId = (await createStaff(office, staffInput({ userId: teacher.userId }), t.db)).id;
      expect((await lastAudit()).action).toBe("staff.created");
      gateId = (await createStaff(office, staffInput({ fullName: "Mr Gate", category: "gate_security", email: "" }), t.db)).id;
      await expect(createStaff(office, staffInput({ fullName: "Copy", userId: teacher.userId }), t.db)).rejects.toThrow();
      const list = await listStaff(office, {}, t.db);
      expect(list.total).toBe(2);
      expect(list.counts.teaching).toBe(1);
      await expect(createStaff(office, staffInput({ category: "pilot" }), t.db)).rejects.toThrow();
    });

    it("assigns a class teacher and a subject teacher, and the gaps go down", async () => {
      const before = await getAssignments(admin, t.db);
      await setClassTeacherArms(admin, teacherId, [arm4A], t.db);
      expect((await lastAudit()).action).toBe("assignment.class_teacher");
      await assignSubject(admin, { staffId: teacherId, subjectId: maths4, armIds: [arm4A] }, t.db);
      const after = await getAssignments(admin, t.db);
      expect(after.unassigned.length).toBe(before.unassigned.length - 1);
      expect(after.teachers.find((x) => x.id === teacherId)!.classTeacherOf).toEqual(["Primary 4A"]);
    });

    it("refuses another level's class, and staff who are not teachers", async () => {
      await expect(assignSubject(admin, { staffId: teacherId, subjectId: maths4, armIds: [arm5A] }, t.db)).rejects.toThrow("own level");
      await expect(assignSubject(admin, { staffId: gateId, subjectId: maths4, armIds: [arm4A] }, t.db)).rejects.toThrow("Teaching");
    });

    it("a subject that has a teacher cannot be removed until the assignment goes", async () => {
      await expect(removeSubject(admin, maths4, t.db)).rejects.toThrow("has a teacher");
      const assignment = (await getAssignments(admin, t.db)).teachers.find((x) => x.id === teacherId)!.assignments[0];
      await removeSubjectAssignment(admin, assignment.id, t.db);
      expect((await getAssignments(admin, t.db)).teachers.find((x) => x.id === teacherId)!.assignments).toHaveLength(0);
    });
  });

  describe("helpers", () => {
    it("School ID prefix: short name, else initials", () => {
      expect(schoolIdPrefix("wis", "Anything")).toBe("WIS");
      expect(schoolIdPrefix("", "Wakefield International School")).toBe("WIS");
      expect(schoolIdPrefix("", "")).toBe("SCH");
    });

    it("phones and dates as Nigerian schools write them", () => {
      expect(normalizePhone("+234 803 555 0142")).toBe("08035550142");
      expect(formatPhone("08035550142")).toBe("0803 555 0142");
      expect(parseDate("14/03/2017")).toBe("2017-03-14");
      expect(parseDate("2017-03-14")).toBe("2017-03-14");
      expect(parseDate("31/02/2017")).toBeNull();
    });

    it("CSV with quotes, commas and a BOM", () => {
      expect(parseCsv('﻿a,b\r\n"7, Road","say ""hi"""\n')).toEqual([["a", "b"], ["7, Road", 'say "hi"']]);
    });
  });
});
