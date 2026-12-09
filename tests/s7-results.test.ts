// S7 results entry and approval. Plan acceptance: "enter, submit, approve, reopen, edit and
// re-approve; audit shows each step; totals match a hand calculation on 5 sample pupils."
// Also: permissions on the server, early-years rubric entry, schemes, tenant isolation.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { desc, eq } from "drizzle-orm";
import {
  auditLog,
  classApprovals,
  classArms,
  pupilComments,
  reportSchemes,
  resultHistory,
  resultSheets,
  subjectResults,
  termSchemes,
  terms,
} from "@/db/schema";
import { withSchool } from "@/db/tenant";
import { ForbiddenError, type Actor } from "@/features/permissions/actor";
import { createPupil } from "@/features/pupils/pupils";
import { approveAllComplete, approveClass, getClassResults, listApprovals, reopenClass } from "@/features/results/approval";
import { getComments, saveComments } from "@/features/results/comments";
import { averageOf, bandFor, totalOf } from "@/features/results/calc";
import { getScheme, listSchemes, saveScheme } from "@/features/results/schemes";
import { getSheet, listMySheets, saveSheet, type SheetRowInput } from "@/features/results/sheets";
import { addSubject, createClass } from "@/features/setup/classes";
import { createSession, openTerm as openSchoolTerm } from "@/features/setup/terms";
import { assignSubject, setClassTeacherArms } from "@/features/staff/assignments";
import { createStaff } from "@/features/staff/service";
import { InputError } from "@/lib/input-error";
import { actorFor, createSchool, createUser } from "./helpers/fixtures";
import { createTestDatabase, type TestDatabase } from "./helpers/test-database";

describe("results", () => {
  let t: TestDatabase;
  let school: string;
  let otherSchool: string;
  let admin: Actor;
  let director: Actor;
  let management: Actor;
  let office: Actor;
  let teacher: Actor; // class teacher of Primary 4A and Nursery 2A
  let maths: Actor; // subject teacher: Mathematics in Primary 4A only
  let otherTeacher: Actor; // subject teacher with no assignments
  let parent: Actor;
  let otherAdmin: Actor;
  let armA: string;
  let nursery: string;
  let mathsId: string;
  let englishId: string;
  let languageId: string;
  const kid: Record<string, string> = {};
  let toddler: string;

  // The 5 sample pupils, worked out by hand with the primary default (CA 1 20, CA 2 20, Exam 60)
  // and the default bands (A 70–100, B 60–69, C 50–59, D 45–49, E 40–44, F 0–39):
  //   Amina    18 + 17   + 52 = 87   A
  //   Bayo     15 + 14   + 44 = 73   A
  //   Chiamaka 12 + 13   + 38 = 63   B
  //   Daniel   10 + 9.5  + 30 = 49.5 D (69.5-style halves grade on the whole part)
  //   Esther    6 +  7   + 22 = 35   F
  //   Class average (87 + 73 + 63 + 49.5 + 35) / 5 = 307.5 / 5 = 61.5
  const HAND: Record<string, [string, string, string, number, string]> = {
    amina: ["18", "17", "52", 87, "A"],
    bayo: ["15", "14", "44", 73, "A"],
    chiamaka: ["12", "13", "38", 63, "B"],
    daniel: ["10", "9.5", "30", 49.5, "D"],
    esther: ["6", "7", "22", 35, "F"],
  };

  const mathsRows = (comment = ""): SheetRowInput[] =>
    Object.entries(HAND).map(([name, [ca1, ca2, exam]]) => ({ pupilId: kid[name], marks: { ca1, ca2, exam }, rubricLevel: "", comment }));
  const englishRows = (): SheetRowInput[] =>
    Object.keys(HAND).map((name) => ({ pupilId: kid[name], marks: { ca1: "15", ca2: "15", exam: "40" }, rubricLevel: "", comment: "" }));
  const audits = async (since: Date) =>
    (await withSchool(school, (tx) => tx.select().from(auditLog).orderBy(desc(auditLog.createdAt)), t.db))
      .filter((a) => a.createdAt >= since)
      .map((a) => a.action)
      .reverse();

  beforeAll(async () => {
    t = await createTestDatabase();
    school = (await createSchool(t.db, "s7-res")).id;
    otherSchool = (await createSchool(t.db, "s7-other")).id;
    const make = async (email: string, groups: string[], id = school) => actorFor(t.db, await createUser(t.db, id, { email, groups }));
    admin = await make("admin@t.ng", ["administrator"]);
    director = await make("head@t.ng", ["director"]);
    management = await make("mgmt@t.ng", ["management"]);
    office = await make("office@t.ng", ["administration"]);
    teacher = await make("teach@t.ng", ["class_teacher"]);
    maths = await make("maths@t.ng", ["subject_teacher"]);
    otherTeacher = await make("other.teacher@t.ng", ["subject_teacher"]);
    parent = await make("parent@t.ng", ["parent"]);
    otherAdmin = await make("other@t.ng", ["administrator"], otherSchool);

    await createSession(
      admin,
      { name: "2026/27", terms: [{ opensOn: "2026-09-14", closesOn: "2026-12-11" }, { opensOn: "2027-01-04", closesOn: "2027-03-26" }, { opensOn: "2027-04-26", closesOn: "2027-07-16" }] },
      t.db,
    );
    const [first] = await withSchool(school, (tx) => tx.select().from(terms).where(eq(terms.number, 1)), t.db);
    await openSchoolTerm(admin, first.id, t.db);

    // Subjects first: a new pupil takes every subject of their level.
    mathsId = (await addSubject(admin, { name: "Mathematics", level: "primary" }, t.db)).id;
    englishId = (await addSubject(admin, { name: "English", level: "primary" }, t.db)).id;
    languageId = (await addSubject(admin, { name: "Language and Literacy", level: "early_years" }, t.db)).id;
    const p4 = (await createClass(admin, { name: "Primary 4", level: "primary", arms: ["A"] }, t.db)).id;
    const n2 = (await createClass(admin, { name: "Nursery 2", level: "early_years", arms: ["A"] }, t.db)).id;
    armA = (await withSchool(school, (tx) => tx.select().from(classArms).where(eq(classArms.classId, p4)), t.db))[0].id;
    nursery = (await withSchool(school, (tx) => tx.select().from(classArms).where(eq(classArms.classId, n2)), t.db))[0].id;

    let phone = 100;
    const add = async (firstName: string, lastName: string, classArmId: string) =>
      (
        await createPupil(
          admin,
          {
            firstName,
            lastName,
            dateOfBirth: "2017-03-14",
            gender: "female",
            classArmId,
            admissionDate: "",
            homeAddress: "",
            guardian: { fullName: `Parent of ${firstName}`, relationship: "Mother", phone: `08035550${phone++}`, email: "" },
          },
          t.db,
        )
      ).id;
    kid.amina = await add("Amina", "Okafor", armA);
    kid.bayo = await add("Bayo", "Ajayi", armA);
    kid.chiamaka = await add("Chiamaka", "Obi", armA);
    kid.daniel = await add("Daniel", "Eze", armA);
    kid.esther = await add("Esther", "Bello", armA);
    toddler = await add("Zainab", "Bello", nursery);

    const staffFor = (actor: Actor, fullName: string) =>
      createStaff(admin, { fullName, category: "teaching", position: "", phone: "", email: "", status: "active", userId: actor.userId }, t.db);
    const tunde = await staffFor(teacher, "Tunde Balogun");
    await setClassTeacherArms(admin, tunde.id, [armA, nursery], t.db);
    const ngozi = await staffFor(maths, "Ngozi Eze");
    await assignSubject(admin, { staffId: ngozi.id, subjectId: mathsId, armIds: [armA] }, t.db);
    await staffFor(otherTeacher, "Ibrahim Musa");
  }, 900_000);

  afterAll(async () => {
    await t?.drop();
  });

  describe("permissions are checked on the server", () => {
    const cases: [string, (a: Actor) => Promise<unknown>, () => Actor[]][] = [
      ["listMySheets", (a) => listMySheets(a, t.db), () => [parent, office]],
      ["getSheet", (a) => getSheet(a, armA, mathsId, t.db), () => [otherTeacher, parent, office]],
      ["saveSheet", (a) => saveSheet(a, { armId: armA, subjectId: mathsId, rows: [], submit: false }, t.db), () => [otherTeacher, parent, office, director, management]],
      ["saveSheet (English, not assigned)", (a) => saveSheet(a, { armId: armA, subjectId: englishId, rows: [], submit: false }, t.db), () => [maths]],
      ["listApprovals", (a) => listApprovals(a, t.db), () => [teacher, maths, parent, office]],
      ["getClassResults", (a) => getClassResults(a, armA, t.db), () => [teacher, maths, parent, office]],
      ["approveClass", (a) => approveClass(a, armA, t.db), () => [teacher, maths, admin, office, parent]],
      ["approveAllComplete", (a) => approveAllComplete(a, t.db), () => [teacher, admin, office]],
      ["reopenClass", (a) => reopenClass(a, armA, "x", t.db), () => [teacher, maths, admin, office]],
      ["saveComments (class teacher)", (a) => saveComments(a, { armId: armA, field: "classTeacherComment", comments: [] }, t.db), () => [maths, otherTeacher, parent, director]],
      ["saveComments (Head of School)", (a) => saveComments(a, { armId: armA, field: "headComment", comments: [] }, t.db), () => [teacher, maths, office, parent]],
      ["listSchemes", (a) => listSchemes(a, t.db), () => [teacher, management, office]],
      ["saveScheme", (a) => saveScheme(a, "primary", { components: [], bands: [], passMark: 40 }, t.db), () => [teacher, management, office]],
    ];
    for (const [name, call, refused] of cases) {
      it(`${name} is refused to groups without the permission`, async () => {
        for (const actor of refused()) await expect(call(actor)).rejects.toThrow(ForbiddenError);
      });
    }

    it("each teacher's list shows only their assignments", async () => {
      const mine = await listMySheets(maths, t.db);
      expect(mine.sheets.map((s) => s.subjectName)).toEqual(["Mathematics"]);
      expect(mine.classCommentArms).toEqual([]);
      const tunde = await listMySheets(teacher, t.db);
      expect(tunde.sheets.map((s) => `${s.armLabel} ${s.subjectName}`).sort()).toEqual([
        "Nursery 2A Language and Literacy",
        "Primary 4A English",
        "Primary 4A Mathematics",
      ]);
      expect(tunde.classCommentArms.map((a) => a.label).sort()).toEqual(["Nursery 2A", "Primary 4A"]);
    });

    it("the subject teacher, the class teacher and the Administrator may edit; approvers may only look", async () => {
      expect((await getSheet(maths, armA, mathsId, t.db)).editable).toBe(true);
      expect((await getSheet(teacher, armA, mathsId, t.db)).editable).toBe(true);
      expect((await getSheet(admin, armA, mathsId, t.db)).editable).toBe(true);
      expect((await getSheet(director, armA, mathsId, t.db)).editable).toBe(false);
    });
  });

  describe("marks", () => {
    it("refuses a mark above the component's maximum, or not a whole or half mark", async () => {
      const row = (ca1: string): SheetRowInput[] => [{ pupilId: kid.amina, marks: { ca1 }, rubricLevel: "", comment: "" }];
      await expect(saveSheet(maths, { armId: armA, subjectId: mathsId, rows: row("21"), submit: false }, t.db)).rejects.toThrow(
        "Amina Okafor, CA 1: enter a mark from 0 to 20",
      );
      await expect(saveSheet(maths, { armId: armA, subjectId: mathsId, rows: row("12.3"), submit: false }, t.db)).rejects.toThrow(InputError);
      await expect(saveSheet(maths, { armId: armA, subjectId: mathsId, rows: row("-1"), submit: false }, t.db)).rejects.toThrow(InputError);
    });

    it("the sums in calc.ts", () => {
      const parts = [{ key: "a", name: "A", max: 40 }, { key: "b", name: "B", max: 60 }];
      expect(totalOf({ a: 12.5, b: 50 }, parts)).toBe(62.5);
      expect(totalOf({ a: 12.5 }, parts)).toBeNull();
      const bands = [{ grade: "A", min: 70, max: 100, remark: "" }, { grade: "B", min: 0, max: 69, remark: "" }];
      expect(bandFor(69.5, bands)?.grade).toBe("B");
      expect(bandFor(70, bands)?.grade).toBe("A");
      expect(averageOf([10, null, 15])).toBe(12.5);
    });
  });

  describe("enter, submit, approve, reopen, edit and re-approve (acceptance)", () => {
    const started = new Date();

    it("a draft is saved; submitting with a missing mark is refused", async () => {
      const partial = mathsRows().map((r) => (r.pupilId === kid.esther ? { ...r, marks: { ca1: "6", ca2: "7", exam: "" } } : r));
      expect((await saveSheet(maths, { armId: armA, subjectId: mathsId, rows: partial, submit: false }, t.db)).changed).toBe(5);
      expect((await getSheet(maths, armA, mathsId, t.db)).status).toBe("draft");
      await expect(saveSheet(maths, { armId: armA, subjectId: mathsId, rows: partial, submit: true }, t.db)).rejects.toThrow(
        "Esther Bello is missing a mark",
      );
    });

    it("totals, grades and the class average match the hand calculation for 5 pupils", async () => {
      await saveSheet(maths, { armId: armA, subjectId: mathsId, rows: mathsRows(), submit: false }, t.db);
      const sheet = await getSheet(maths, armA, mathsId, t.db);
      for (const [name, [, , , total, grade]] of Object.entries(HAND)) {
        const row = sheet.rows.find((r) => r.pupilId === kid[name])!;
        expect([name, row.total, row.grade]).toEqual([name, total, grade]);
      }
      expect(sheet.average).toBe(61.5);
      expect(sheet.scored).toBe(5);
    });

    it("submitting locks the sheet for teachers", async () => {
      await saveSheet(maths, { armId: armA, subjectId: mathsId, rows: mathsRows(), submit: true }, t.db);
      const sheet = await getSheet(maths, armA, mathsId, t.db);
      expect([sheet.status, sheet.editable]).toEqual(["submitted", false]);
      await expect(saveSheet(teacher, { armId: armA, subjectId: mathsId, rows: mathsRows("x"), submit: false }, t.db)).rejects.toThrow(
        "This sheet is submitted. Ask an approver to reopen the class to change it.",
      );
    });

    it("the class cannot be approved until every subject is in", async () => {
      expect((await listApprovals(director, t.db)).rows.find((r) => r.arm.id === armA)).toMatchObject({ subjectsIn: 1, subjects: 2, status: "missing" });
      await expect(approveClass(director, armA, t.db)).rejects.toThrow("Missing: English.");
    });

    it("the class teacher submits English; a Director approves and is named", async () => {
      await saveSheet(teacher, { armId: armA, subjectId: englishId, rows: englishRows(), submit: true }, t.db);
      expect((await listApprovals(director, t.db)).rows.find((r) => r.arm.id === armA)?.status).toBe("ready");
      await approveClass(director, armA, t.db);
      const page = await getClassResults(director, armA, t.db);
      expect(page.status).toBe("approved");
      expect(page.approval?.by).toBe(director.fullName);
      expect(page.approval?.at).toMatch(/\d/);
      await expect(approveClass(management, armA, t.db)).rejects.toThrow("already approved");
      await expect(saveSheet(maths, { armId: armA, subjectId: mathsId, rows: mathsRows("x"), submit: false }, t.db)).rejects.toThrow(
        "These results are approved",
      );
    });

    it("reopening needs a reason and sends every subject back to draft", async () => {
      await expect(reopenClass(director, armA, "  ", t.db)).rejects.toThrow("Enter the reason for reopening");
      await reopenClass(director, armA, "Exam mark corrected for one pupil", t.db);
      const page = await getClassResults(director, armA, t.db);
      expect(page.status).toBe("not_started");
      expect(page.subjects.every((s) => !s.submitted)).toBe(true);
      expect((await getSheet(maths, armA, mathsId, t.db)).editable).toBe(true);
    });

    it("the teacher edits and resubmits; Management re-approves", async () => {
      const fixed = mathsRows().map((r) => (r.pupilId === kid.esther ? { ...r, marks: { ca1: "6", ca2: "7", exam: "27" } } : r));
      await saveSheet(maths, { armId: armA, subjectId: mathsId, rows: fixed, submit: true }, t.db);
      await saveSheet(teacher, { armId: armA, subjectId: englishId, rows: englishRows(), submit: true }, t.db);
      expect(await approveAllComplete(management, t.db)).toBe(1);
      const esther = (await getSheet(director, armA, mathsId, t.db)).rows.find((r) => r.pupilId === kid.esther)!;
      expect([esther.total, esther.grade]).toEqual([40, "E"]);
    });

    it("the Administrator can still edit; the change clears the approval and is re-approved", async () => {
      const edited = mathsRows().map((r) => (r.pupilId === kid.esther ? { ...r, marks: { ca1: "6", ca2: "8", exam: "27" } } : r));
      expect((await saveSheet(admin, { armId: armA, subjectId: mathsId, rows: edited, submit: false }, t.db)).changed).toBe(1);
      expect((await getClassResults(director, armA, t.db)).status).toBe("ready");
      await approveClass(director, armA, t.db);
      expect((await getClassResults(director, armA, t.db)).status).toBe("approved");
    });

    it("the audit log and the history show each step", async () => {
      const actions = await audits(started);
      for (const step of ["scores.saved", "scores.submitted", "results.approved", "results.reopened", "results.approval_cleared"]) {
        expect(actions).toContain(step);
      }
      expect(actions.filter((a) => a === "results.approved")).toHaveLength(3);
      const history = (await getClassResults(director, armA, t.db)).history.map((h) => h.action).reverse();
      expect(history).toEqual([
        "submitted",
        "submitted",
        "approved",
        "reopened",
        "submitted",
        "submitted",
        "approved",
        "edited",
        "approved",
      ]);
      const reopened = (await getClassResults(director, armA, t.db)).history.find((h) => h.action === "reopened")!;
      expect([reopened.detail, reopened.by]).toEqual(["Exam mark corrected for one pupil", director.fullName]);
      const [saved] = await withSchool(
        school,
        (tx) => tx.select().from(auditLog).where(eq(auditLog.action, "results.approval_cleared")),
        t.db,
      );
      expect(saved.actorName).toBe(admin.fullName);
      const [edit] = (await withSchool(school, (tx) => tx.select().from(auditLog).where(eq(auditLog.actorName, admin.fullName)).orderBy(desc(auditLog.createdAt)), t.db)).filter(
        (a) => a.action === "scores.saved",
      );
      expect(edit.oldValue).toEqual({ "Esther Bello": "CA 1 6, CA 2 7, Exam 27" });
      expect(edit.newValue).toEqual({ "Esther Bello": "CA 1 6, CA 2 8, Exam 27" });
    });
  });

  describe("comments", () => {
    it("the class teacher comment is locked once approved; the Head of School writes theirs", async () => {
      await expect(
        saveComments(teacher, { armId: armA, field: "classTeacherComment", comments: [{ pupilId: kid.amina, comment: "A diligent pupil." }] }, t.db),
      ).rejects.toThrow("These results are approved");
      await saveComments(director, { armId: armA, field: "headComment", comments: [{ pupilId: kid.amina, comment: "A lovely first term." }] }, t.db);
      const rows = (await getComments(director, armA, "headComment", t.db)).rows;
      expect(rows.find((r) => r.pupilId === kid.amina)?.headComment).toBe("A lovely first term.");
      expect((await getClassResults(director, armA, t.db)).status).toBe("approved");
    });

    it("the class teacher writes comments in an open class", async () => {
      await saveComments(teacher, { armId: nursery, field: "classTeacherComment", comments: [{ pupilId: toddler, comment: "Settled in well." }] }, t.db);
      expect((await getComments(teacher, nursery, "classTeacherComment", t.db)).rows[0].classTeacherComment).toBe("Settled in well.");
    });
  });

  describe("early years rubric", () => {
    it("needs a level and a comment for every pupil before submitting", async () => {
      const sheet = await getSheet(teacher, nursery, languageId, t.db);
      expect(sheet.rubric.map((l) => l.label)).toEqual(["Emerging", "Developing", "Secure", "Exceeding"]);
      const row = (rubricLevel: string, comment: string): SheetRowInput[] => [{ pupilId: toddler, marks: {}, rubricLevel, comment }];
      await expect(saveSheet(teacher, { armId: nursery, subjectId: languageId, rows: row("2", ""), submit: true }, t.db)).rejects.toThrow(
        "Zainab Bello needs a level and a comment",
      );
      await expect(saveSheet(teacher, { armId: nursery, subjectId: languageId, rows: row("9", "x"), submit: false }, t.db)).rejects.toThrow(
        "choose a level from the list",
      );
      await saveSheet(teacher, { armId: nursery, subjectId: languageId, rows: row("2", "Recognises most letter sounds."), submit: true }, t.db);
      const after = await getSheet(teacher, nursery, languageId, t.db);
      expect([after.status, after.rows[0].rubricLevel, after.rows[0].comment]).toEqual(["submitted", 2, "Recognises most letter sounds."]);
      await approveClass(director, nursery, t.db);
    });
  });

  describe("report schemes", () => {
    const bands = [
      { grade: "A", minScore: 75, maxScore: 100, remark: "Excellent" },
      { grade: "B", minScore: 50, maxScore: 74, remark: "Good" },
      { grade: "F", minScore: 0, maxScore: 49, remark: "Needs support" },
    ];

    it("components must add up to 100; early years has no scheme to edit", async () => {
      await expect(
        saveScheme(admin, "primary", { components: [{ key: "", name: "Exam", max: 90 }], bands, passMark: 40 }, t.db),
      ).rejects.toThrow("They add up to 90.");
      await expect(saveScheme(admin, "early_years", { components: [], bands, passMark: 40 }, t.db)).rejects.toThrow("Early years has no scores");
      await expect(
        saveScheme(admin, "primary", { components: [{ key: "", name: "Exam", max: 100 }], bands: [bands[0]], passMark: 40 }, t.db),
      ).rejects.toThrow("Add at least two grades.");
    });

    it("a saved scheme applies from the next term: this term keeps its copy", async () => {
      await saveScheme(
        admin,
        "primary",
        { components: [{ key: "ca1", name: "Test", max: 40 }, { key: "", name: "Exam", max: 60 }], bands, passMark: 50 },
        t.db,
      );
      const scheme = await getScheme(admin, "primary", t.db);
      expect(scheme.components.map((c) => `${c.key}:${c.name}:${c.max}`)).toEqual(["ca1:Test:40", "exam:Exam:60"]);
      expect(scheme.stored).toBe(true);
      const sheet = await getSheet(director, armA, mathsId, t.db);
      expect(sheet.scheme.components.map((c) => c.name)).toEqual(["CA 1", "CA 2", "Exam"]);
      expect(sheet.rows.find((r) => r.pupilId === kid.amina)?.grade).toBe("A");
    });
  });

  describe("tenant isolation", () => {
    const count = (id: string) =>
      withSchool(
        id,
        async (tx) => [
          (await tx.select().from(reportSchemes)).length,
          (await tx.select().from(termSchemes)).length,
          (await tx.select().from(subjectResults)).length,
          (await tx.select().from(resultSheets)).length,
          (await tx.select().from(classApprovals)).length,
          (await tx.select().from(pupilComments)).length,
          (await tx.select().from(resultHistory)).length,
        ],
        t.db,
      );

    it("another school sees none of this school's results", async () => {
      expect((await count(school)).every((n) => n > 0)).toBe(true);
      expect(await count(otherSchool)).toEqual([0, 0, 0, 0, 0, 0, 0]);
    });

    it("another school's Administrator cannot open this school's sheet or schemes", async () => {
      await expect(getSheet(otherAdmin, armA, mathsId, t.db)).rejects.toThrow(InputError);
      expect((await listSchemes(otherAdmin, t.db)).every((s) => !s.stored)).toBe(true);
    });
  });
});
