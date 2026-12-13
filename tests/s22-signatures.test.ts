// Report card signatures (S22): who has "My signature", saving (PNG only, size limit, audit),
// the class teacher's and the Director's signatures frozen onto the cards at approval, a later
// change not altering approved cards, reopening removing them, and tenant isolation.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { desc, eq } from "drizzle-orm";
import { auditLog, classArms, signatures, terms } from "@/db/schema";
import { withSchool } from "@/db/tenant";
import { ForbiddenError, type Actor } from "@/features/permissions/actor";
import { createPupil } from "@/features/pupils/pupils";
import { getClassCards } from "@/features/reports/cards";
import { approveClass, reopenClass } from "@/features/results/approval";
import { saveSheet } from "@/features/results/sheets";
import { addSubject, createClass } from "@/features/setup/classes";
import { createSession, openTerm } from "@/features/setup/terms";
import { getMySignature, saveMySignature, signatureRole, toDataUrl } from "@/features/signatures/service";
import { setClassTeacherArms } from "@/features/staff/assignments";
import { createStaff } from "@/features/staff/service";
import { InputError } from "@/lib/input-error";
import { actorFor, createSchool, createUser } from "./helpers/fixtures";
import { createTestDatabase, type TestDatabase } from "./helpers/test-database";

// A PNG header plus bytes: what the browser sends. The number makes each image different.
const png = (n: number, size = 200) => Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, n]), Buffer.alloc(size - 9)]);

describe("signatures", () => {
  let t: TestDatabase;
  let school: string;
  let otherSchool: string;
  let director: Actor;
  let management: Actor;
  let teacher: Actor;
  let office: Actor;
  let parent: Actor;
  let armA: string;
  let submitEnglish: () => Promise<unknown>;

  const lastAudit = async () => (await withSchool(school, (tx) => tx.select().from(auditLog).orderBy(desc(auditLog.createdAt)).limit(1), t.db))[0];
  const approval = async () => (await getClassCards(director, { armId: armA }, t.db)).approval;

  beforeAll(async () => {
    t = await createTestDatabase();
    school = (await createSchool(t.db, "s22-sig")).id;
    otherSchool = (await createSchool(t.db, "s22-other")).id;
    const make = async (email: string, groups: string[], id = school) => actorFor(t.db, await createUser(t.db, id, { email, groups }));
    const admin = await make("admin@t.ng", ["administrator"]);
    director = await make("head@t.ng", ["director"]);
    management = await make("mgmt@t.ng", ["management"]);
    teacher = await make("teach@t.ng", ["class_teacher"]);
    office = await make("office@t.ng", ["administration"]);
    parent = await make("parent@t.ng", ["parent"]);

    await createSession(admin, { name: "2026/27", terms: [{ opensOn: "2026-09-14", closesOn: "2026-12-11" }, { opensOn: "2027-01-04", closesOn: "2027-03-26" }, { opensOn: "2027-04-26", closesOn: "2027-07-16" }] }, t.db);
    const [first] = await withSchool(school, (tx) => tx.select().from(terms).where(eq(terms.number, 1)), t.db);
    await openTerm(admin, first.id, t.db);
    const english = (await addSubject(admin, { name: "English", level: "primary" }, t.db)).id;
    const p4 = (await createClass(admin, { name: "Primary 4", level: "primary", arms: ["A"] }, t.db)).id;
    armA = (await withSchool(school, (tx) => tx.select().from(classArms).where(eq(classArms.classId, p4)), t.db))[0].id;
    const pupil = await createPupil(
      admin,
      { firstName: "Amina", lastName: "Okafor", dateOfBirth: "2016-03-14", gender: "female", classArmId: armA, admissionDate: "", homeAddress: "", guardian: { fullName: "Mrs Okafor", relationship: "Mother", phone: "08035550142", email: "" } },
      t.db,
    );
    const tunde = await createStaff(admin, { fullName: "Tunde Balogun", category: "teaching", position: "", phone: "", email: "", status: "active", userId: teacher.userId }, t.db);
    await setClassTeacherArms(admin, tunde.id, [armA], t.db);
    submitEnglish = () =>
      saveSheet(teacher, { armId: armA, subjectId: english, rows: [{ pupilId: pupil.id, marks: { ca1: "15", ca2: "15", exam: "40" }, rubricLevel: "", comment: "" }], submit: true }, t.db);
    await submitEnglish();
  }, 900_000);

  afterAll(async () => {
    await t?.drop();
  });

  it("Directors sign as Head of School, score enterers as class teacher; others have no page", async () => {
    expect(signatureRole(director)).toBe("director");
    expect(signatureRole(teacher)).toBe("class_teacher");
    expect(signatureRole(parent)).toBeNull();
    expect(signatureRole(office)).toBeNull();
    await expect(saveMySignature(parent, png(1), t.db)).rejects.toBeInstanceOf(ForbiddenError);
    await expect(getMySignature(office, t.db)).rejects.toBeInstanceOf(ForbiddenError);
  });

  it("saves a PNG only, within 60 KB, with an audit record", async () => {
    await expect(saveMySignature(teacher, Buffer.from("not a png"), t.db)).rejects.toBeInstanceOf(InputError);
    await expect(saveMySignature(teacher, png(1, 70_000), t.db)).rejects.toThrow("too large");
    await expect(saveMySignature(teacher, Buffer.alloc(0), t.db)).rejects.toThrow("Draw or upload");
    await saveMySignature(teacher, png(1), t.db);
    expect((await lastAudit()).action).toBe("signature.changed");
    expect((await getMySignature(teacher, t.db)).image).toBe(toDataUrl(png(1)));
  });

  it("approval freezes the class teacher's and the Director's signatures onto the cards", async () => {
    await saveMySignature(director, png(2), t.db);
    // Management approves: the Director's saved signature still prints above Head of School.
    await approveClass(management, armA, t.db);
    const a = await approval();
    expect(a?.signatures.classTeacher).toBe(toDataUrl(png(1)));
    expect(a?.signatures.director).toBe(toDataUrl(png(2)));
  });

  it("a later change does not alter approved cards; reopening removes the signatures", async () => {
    await saveMySignature(teacher, png(3), t.db);
    expect((await approval())?.signatures.classTeacher).toBe(toDataUrl(png(1)));
    await reopenClass(director, armA, "Check a mark", t.db);
    expect(await approval()).toBeNull();
    // Submitted and approved again: today's signatures.
    await submitEnglish();
    await approveClass(director, armA, t.db);
    expect((await approval())?.signatures.classTeacher).toBe(toDataUrl(png(3)));
    // Reopen, resubmit and approve again: many round trips on a remote test database.
  }, 240_000);

  it("keeps signatures inside their school (RLS)", async () => {
    expect(await withSchool(otherSchool, (tx) => tx.select().from(signatures), t.db)).toHaveLength(0);
    await expect(
      withSchool(otherSchool, (tx) => tx.insert(signatures).values({ schoolId: school, userId: teacher.userId, image: png(9) }), t.db),
    ).rejects.toThrow();
    // Rows are never changed: the app's role has no UPDATE.
    await expect(withSchool(school, (tx) => tx.update(signatures).set({ image: png(8) }), t.db)).rejects.toThrow();
  });
});
