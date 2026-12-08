// Every S3 table: school A's context never sees school B's rows, even with no filter,
// and cannot read or change school B's pupils, guardians or staff by id.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { armClassTeachers, classArms, families, guardians, pupilSubjects, pupils, staff, subjectTeachers } from "@/db/schema";
import { withSchool } from "@/db/tenant";
import type { Actor } from "@/features/permissions/actor";
import { updateGuardian } from "@/features/pupils/families";
import { getPupil, setPupilStatus } from "@/features/pupils/pupils";
import { addSubject, createClass } from "@/features/setup/classes";
import { assignSubject, setClassTeacherArms } from "@/features/staff/assignments";
import { createStaff, getStaff } from "@/features/staff/service";
import { createPupil } from "@/features/pupils/pupils";
import { actorFor, createSchool, createUser } from "./helpers/fixtures";
import { createTestDatabase, type TestDatabase } from "./helpers/test-database";

describe("S3 tenant isolation", () => {
  let t: TestDatabase;
  let schoolA: string;
  let schoolB: string;
  let adminA: Actor;
  let pupilB: string;
  let staffB: string;
  let guardianB: string;

  beforeAll(async () => {
    t = await createTestDatabase();
    schoolA = (await createSchool(t.db, "s3-iso-a")).id;
    schoolB = (await createSchool(t.db, "s3-iso-b")).id;
    adminA = await actorFor(t.db, await createUser(t.db, schoolA, { email: "a@test.ng", groups: ["administrator"] }));
    const adminB = await actorFor(t.db, await createUser(t.db, schoolB, { email: "b@test.ng", groups: ["administrator"] }));
    for (const admin of [adminA, adminB]) {
      const cls = await createClass(admin, { name: "Primary 5", level: "primary", arms: ["A"] }, t.db);
      const subject = await addSubject(admin, { name: "Mathematics", level: "primary" }, t.db);
      const [arm] = await withSchool(admin.schoolId, (tx) => tx.select().from(classArms).where(eq(classArms.classId, cls.id)), t.db);
      const pupil = await createPupil(
        admin,
        {
          firstName: "Tola",
          lastName: "Ade",
          dateOfBirth: "2016-05-01",
          gender: "female",
          classArmId: arm.id,
          admissionDate: "2026-09-14",
          homeAddress: "",
          guardian: { fullName: "Mrs Ade", relationship: "Mother", phone: "08035550142", email: "" },
        },
        t.db,
      );
      const teacher = await createStaff(
        admin,
        { fullName: "Mr Bello", category: "teaching", position: "Teacher", phone: "", email: "", status: "active", userId: "" },
        t.db,
      );
      await setClassTeacherArms(admin, teacher.id, [arm.id], t.db);
      await assignSubject(admin, { staffId: teacher.id, subjectId: subject.id, armIds: [arm.id] }, t.db);
      if (admin === adminB) {
        pupilB = pupil.id;
        staffB = teacher.id;
      }
    }
    guardianB = (await withSchool(schoolB, (tx) => tx.select().from(guardians), t.db))[0].id;
  }, 300_000);

  afterAll(async () => {
    await t?.drop();
  });

  const tables = { families, guardians, pupils, pupilSubjects, staff, armClassTeachers, subjectTeachers };

  for (const [name, table] of Object.entries(tables)) {
    it(`${name}: school A sees only its own rows without any filter`, async () => {
      const rows = await withSchool(schoolA, (tx) => tx.select().from(table), t.db);
      expect(rows.length).toBeGreaterThan(0);
      expect(rows.every((r) => r.schoolId === schoolA)).toBe(true);
    });
  }

  it("school A cannot read or change school B's pupil, guardian or staff by id", async () => {
    expect(await getPupil(adminA, pupilB, t.db)).toBeNull();
    expect(await getStaff(adminA, staffB, t.db)).toBeNull();
    await expect(setPupilStatus(adminA, pupilB, "withdrawn", t.db)).rejects.toThrow("no longer exists");
    await expect(
      updateGuardian(adminA, guardianB, { fullName: "Taken", relationship: "", phone: "08035550199", email: "", isPrimary: true }, t.db),
    ).rejects.toThrow("no longer exists");
    const [pupil] = await withSchool(schoolB, (tx) => tx.select().from(pupils).where(eq(pupils.id, pupilB)), t.db);
    expect(pupil.status).toBe("active");
  });

  it("the same guardian phone in two schools makes two separate families", async () => {
    const a = await withSchool(schoolA, (tx) => tx.select().from(families), t.db);
    const b = await withSchool(schoolB, (tx) => tx.select().from(families), t.db);
    expect(a).toHaveLength(1);
    expect(b).toHaveLength(1);
    expect(a[0].qrToken).not.toBe(b[0].qrToken);
  });
});
