// S8 report cards. Plan acceptance: "the five layouts render for sample pupils; a card matches
// the Excel original's numbers for 3 Wakefield pupils". The owner chose Figma's four layouts.
// The Excel workbook is not in the repository, so the numbers are checked against Figma A07.3c
// (rebuilt from that workbook) with the workbook's grade key.
// Also: permissions on the server, preview before approval, attendance halves, layouts per
// level, tenant isolation for report_layouts.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { desc, eq } from "drizzle-orm";
import { attendanceMarks, auditLog, classArms, reportLayouts, terms } from "@/db/schema";
import { withSchool } from "@/db/tenant";
import { ForbiddenError, type Actor } from "@/features/permissions/actor";
import { createPupil } from "@/features/pupils/pupils";
import { classNumbers, ageOn, examKeyOf, formatDays, type CardResultInput, type CardSubjectInfo } from "@/features/reports/card-calc";
import { getClassCards } from "@/features/reports/cards";
import { getReportSettings, saveReportSettings } from "@/features/reports/layouts";
import { listReportClasses } from "@/features/reports/list";
import { approveClass } from "@/features/results/approval";
import { saveComments } from "@/features/results/comments";
import { saveSheet, type SheetRowInput } from "@/features/results/sheets";
import { addSubject, createClass } from "@/features/setup/classes";
import { getProfile, updateProfile } from "@/features/setup/profile";
import { createSession, openTerm as openSchoolTerm } from "@/features/setup/terms";
import { assignSubject, setClassTeacherArms } from "@/features/staff/assignments";
import { createStaff } from "@/features/staff/service";
import { InputError } from "@/lib/input-error";
import { actorFor, createSchool, createUser } from "./helpers/fixtures";
import { createTestDatabase, type TestDatabase } from "./helpers/test-database";

// Wakefield's workbook grade key (Master brief 13.1), with the 39–40 gap closed.
const WORKBOOK_BANDS = [
  { grade: "A", min: 90, max: 100, remark: "Excellent" },
  { grade: "B", min: 70, max: 89, remark: "Very good" },
  { grade: "C", min: 60, max: 69, remark: "Good" },
  { grade: "D", min: 50, max: 59, remark: "Fair" },
  { grade: "E", min: 40, max: 49, remark: "Pass" },
  { grade: "F", min: 0, max: 39, remark: "Fail" },
];
const FOUR_CAS = [
  { key: "ca1", name: "C.A 1", max: 10 },
  { key: "ca2", name: "C.A 2", max: 10 },
  { key: "ca3", name: "C.A 3", max: 10 },
  { key: "ca4", name: "C.A 4", max: 10 },
  { key: "exam", name: "Exam", max: 60 },
];

describe("report card numbers (Figma A07.3c, Chidinma Olisakwe)", () => {
  // [subject, group, gradeOnly, CA1, CA2, CA3, CA4, Exam, expected total, expected grade]
  const ROWS: [string, string, boolean, number, number, number, number, number, number, string][] = [
    ["Comprehension", "Literacy", false, 9, 8, 10, 9, 56, 92, "A"],
    ["Grammar", "Literacy", false, 8, 9, 10, 9, 45, 81, "B"],
    ["Spelling", "Literacy", false, 9, 9, 9, 9, 56, 92, "A"],
    ["Creative Writing", "Literacy", false, 9, 9, 9, 9, 60, 96, "A"],
    ["Verbal Reasoning", "Literacy", false, 9, 9, 9, 9, 49, 85, "B"],
    ["Diction / Reading", "Literacy", false, 9, 9, 9, 9, 54, 90, "A"],
    ["Mathematics", "Numeracy", false, 8, 8, 10, 9, 33, 68, "C"],
    ["Mental Math", "Numeracy", false, 8.5, 8, 10, 10, 59, 95.5, "A"],
    ["Quantitative Reasoning", "Numeracy", false, 5, 9, 10, 10, 49, 83, "B"],
    ["Science", "", false, 10, 10, 10, 10, 53, 93, "A"],
    ["Social Studies", "", false, 8, 9, 10, 10, 54, 91, "A"],
    ["ICT", "", false, 8, 8, 10, 10, 46, 82, "B"],
    ["Yoruba", "", true, 8, 8, 8, 8, 45, 77, "B"],
    ["Creative Arts", "", true, 9, 9, 9, 9, 56, 92, "A"],
  ];
  const subjects: CardSubjectInfo[] = ROWS.map(([name, group, gradeOnly]) => ({ id: name, name, group, gradeOnly }));
  const chidinma: CardResultInput[] = ROWS.map(([name, , , ca1, ca2, ca3, ca4, exam]) => ({
    pupilId: "chidinma",
    subjectId: name,
    marks: { ca1, ca2, ca3, ca4, exam },
    rubricLevel: null,
    comment: `${name} comment`,
  }));
  // A classmate with 70 in every subject, so class averages and highest marks are known.
  const classmate: CardResultInput[] = ROWS.map(([name]) => ({
    pupilId: "classmate",
    subjectId: name,
    marks: { ca1: 7, ca2: 7, ca3: 7, ca4: 7, exam: 42 },
    rubricLevel: null,
    comment: "",
  }));
  const numbers = classNumbers([...chidinma, ...classmate], subjects, FOUR_CAS, WORKBOOK_BANDS);
  const card = numbers.pupils.get("chidinma")!;

  it("every subject total and grade matches the card", () => {
    for (const [name, , , , , , , , total, grade] of ROWS) {
      const row = card.subjects.find((s) => s.name === name)!;
      expect([name, row.total, row.grade]).toEqual([name, total, grade]);
    }
    const mental = card.subjects.find((s) => s.name === "Mental Math")!;
    expect([mental.caTotal, mental.exam]).toEqual([36.5, 59]);
  });

  it("the overall average leaves out grade-only subjects: 87.4%, grade B", () => {
    // (92+81+92+96+85+90 + 68+95.5+83 + 93+91+82) / 12 = 1048.5 / 12 = 87.375
    expect(card.average).toBe(87.4);
    expect(card.grade).toBe("B");
    expect([card.totalScore, card.outOf]).toEqual([1048.5, 1200]);
  });

  it("groups make one chart bar each: Literacy 89.3, Numeracy 82.2", () => {
    expect(card.units.map((u) => [u.name, u.pupil])).toEqual([
      ["Literacy", 89.3],
      ["Numeracy", 82.2],
      ["ICT", 82],
      ["Science", 93],
      ["Social Studies", 91],
    ]);
  });

  it("subjects print grouped first, then on their own row, then grade only", () => {
    expect(card.subjects.map((s) => s.name).slice(0, 3)).toEqual(["Comprehension", "Creative Writing", "Diction / Reading"]);
    expect(card.subjects.map((s) => s.name).slice(-2)).toEqual(["Creative Arts", "Yoruba"]);
  });

  it("class average and highest mark compare with the class; nobody is ranked", () => {
    const comp = card.subjects.find((s) => s.name === "Comprehension")!;
    expect([comp.classAverage, comp.highest]).toEqual([81, 92]);
    expect(numbers.pupils.get("classmate")!.average).toBe(70);
    expect(numbers.classAverage).toBe(78.7); // (87.375 rounded 87.4 + 70) / 2
    expect(Object.keys(card)).not.toContain("position");
  });

  it("small helpers", () => {
    expect(examKeyOf(FOUR_CAS)).toBe("exam");
    expect(examKeyOf([{ key: "a", name: "A", max: 40 }, { key: "b", name: "Final", max: 60 }])).toBe("b");
    expect(formatDays(57.5)).toBe("57.5");
    expect(formatDays(58)).toBe("58");
    expect(ageOn("2015-12-01", "2026-09-14")).toBe(10);
    expect(ageOn("2015-09-14", "2026-09-14")).toBe(11);
  });
});

describe("report cards", () => {
  let t: TestDatabase;
  let school: string;
  let otherSchool: string;
  let admin: Actor;
  let director: Actor;
  let management: Actor;
  let office: Actor;
  let teacher: Actor; // class teacher of Primary 4A and Nursery 2A
  let maths: Actor; // subject teacher only
  let parent: Actor;
  let otherAdmin: Actor;
  let armA: string;
  let nursery: string;
  let mathsId: string;
  let englishId: string;
  let languageId: string;
  let termId: string;
  const kid: Record<string, string> = {};
  let toddler: string;

  // The S7 sample pupils (Mathematics) plus 15/15/40 = 70 in English for everyone.
  const MATHS: Record<string, [string, string, string]> = {
    amina: ["18", "17", "52"],
    bayo: ["15", "14", "44"],
    chiamaka: ["12", "13", "38"],
  };
  const rows = (marks: (name: string) => Record<string, string>, comment = ""): SheetRowInput[] =>
    Object.keys(MATHS).map((name) => ({ pupilId: kid[name], marks: marks(name), rubricLevel: "", comment }));

  beforeAll(async () => {
    t = await createTestDatabase();
    school = (await createSchool(t.db, "s8-rep")).id;
    otherSchool = (await createSchool(t.db, "s8-other")).id;
    const make = async (email: string, groups: string[], id = school) => actorFor(t.db, await createUser(t.db, id, { email, groups }));
    admin = await make("admin@t.ng", ["administrator"]);
    director = await make("head@t.ng", ["director"]);
    management = await make("mgmt@t.ng", ["management"]);
    office = await make("office@t.ng", ["administration"]);
    teacher = await make("teach@t.ng", ["class_teacher"]);
    maths = await make("maths@t.ng", ["subject_teacher"]);
    parent = await make("parent@t.ng", ["parent"]);
    otherAdmin = await make("other@t.ng", ["administrator"], otherSchool);

    await createSession(
      admin,
      { name: "2026/27", terms: [{ opensOn: "2026-09-14", closesOn: "2026-12-11" }, { opensOn: "2027-01-04", closesOn: "2027-03-26" }, { opensOn: "2027-04-26", closesOn: "2027-07-16" }] },
      t.db,
    );
    const [first] = await withSchool(school, (tx) => tx.select().from(terms).where(eq(terms.number, 1)), t.db);
    termId = first.id;
    await openSchoolTerm(admin, first.id, t.db);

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
            dateOfBirth: "2016-03-14",
            gender: "female",
            classArmId,
            admissionDate: "",
            homeAddress: "",
            guardian: { fullName: `Parent of ${firstName}`, relationship: "Mother", phone: `08035551${phone++}`, email: "" },
          },
          t.db,
        )
      ).id;
    kid.amina = await add("Amina", "Okafor", armA);
    kid.bayo = await add("Bayo", "Ajayi", armA);
    kid.chiamaka = await add("Chiamaka", "Obi", armA);
    toddler = await add("Zainab", "Bello", nursery);

    const staffFor = (actor: Actor, fullName: string) =>
      createStaff(admin, { fullName, category: "teaching", position: "", phone: "", email: "", status: "active", userId: actor.userId }, t.db);
    const tunde = await staffFor(teacher, "Tunde Balogun");
    await setClassTeacherArms(admin, tunde.id, [armA, nursery], t.db);
    const ngozi = await staffFor(maths, "Ngozi Eze");
    await assignSubject(admin, { staffId: ngozi.id, subjectId: mathsId, armIds: [armA] }, t.db);

    // Results for Primary 4A, submitted but not yet approved.
    await saveSheet(maths, { armId: armA, subjectId: mathsId, rows: rows((n) => ({ ca1: MATHS[n][0], ca2: MATHS[n][1], exam: MATHS[n][2] }), "Strong reasoning."), submit: true }, t.db);
    await saveSheet(teacher, { armId: armA, subjectId: englishId, rows: rows(() => ({ ca1: "15", ca2: "15", exam: "40" }), "Reads well."), submit: true }, t.db);
    await saveComments(teacher, { armId: armA, field: "classTeacherComment", comments: [{ pupilId: kid.amina, comment: "Amina works carefully." }] }, t.db);
    await saveSheet(
      teacher,
      { armId: nursery, subjectId: languageId, rows: [{ pupilId: toddler, marks: {}, rubricLevel: "2", comment: "Recognises most letter sounds." }], submit: true },
      t.db,
    );
    // Amina: a whole day and a half day (scan-out at lunch) on two open days.
    await withSchool(
      school,
      (tx) =>
        tx.insert(attendanceMarks).values([
          { schoolId: school, pupilId: kid.amina, day: "2026-09-14", classArmId: armA, morning: true, afternoon: true },
          { schoolId: school, pupilId: kid.amina, day: "2026-09-15", classArmId: armA, morning: true, afternoon: false },
        ]),
      t.db,
    );
  }, 900_000);

  afterAll(async () => {
    await t?.drop();
  });

  describe("permissions are checked on the server", () => {
    const cases: [string, (a: Actor) => Promise<unknown>, () => Actor[], () => Actor[]][] = [
      ["getClassCards", (a) => getClassCards(a, { armId: armA }, t.db), () => [maths, parent], () => [admin, director, management, office, teacher]],
      ["listReportClasses", (a) => listReportClasses(a, undefined, t.db), () => [parent], () => [admin, director, office, teacher, maths]],
      ["getReportSettings", (a) => getReportSettings(a, "primary", t.db), () => [teacher, management, office, parent], () => [admin, director]],
      ["saveReportSettings", (a) => saveReportSettings(a, "primary", { layout: "classic", subjects: [] }, t.db), () => [teacher, management, office, parent], () => [admin]],
    ];
    for (const [name, call, refused, allowed] of cases) {
      it(`${name}: allowed groups succeed, others are refused`, async () => {
        for (const actor of refused()) await expect(call(actor)).rejects.toThrow(ForbiddenError);
        // Allowed: the call finishes without an error (saveReportSettings returns nothing).
        for (const actor of allowed()) await call(actor);
      });
    }

    it("a class teacher sees only their own classes; a subject teacher sees none", async () => {
      expect((await listReportClasses(teacher, undefined, t.db)).rows.map((r) => r.arm.label).sort()).toEqual(["Nursery 2A", "Primary 4A"]);
      expect((await listReportClasses(maths, undefined, t.db)).rows).toEqual([]);
    });
  });

  describe("preview, approval and the card's contents", () => {
    it("before approval the cards are a preview", async () => {
      const data = await getClassCards(office, { armId: armA }, t.db);
      expect(data.approval).toBeNull();
      expect((await listReportClasses(office, undefined, t.db)).rows.find((r) => r.arm.id === armA)?.approved).toBe(false);
    });

    it("after approval the card names the approver; numbers match S7's hand calculation", async () => {
      await updateProfile(admin, { ...(await profileInput()), headName: "Samuel Ogunleye" }, t.db);
      await approveClass(director, armA, t.db);
      const data = await getClassCards(office, { armId: armA }, t.db);
      expect(data.approval?.by).toBe(director.fullName);
      expect(data.layout).toBe("classic");
      expect(data.classSize).toBe(3);
      expect(data.classTeacher).toBe("Tunde Balogun");
      expect(data.headName).toBe("Samuel Ogunleye");
      expect(data.nextTermBegins).toBe("2027-01-04");
      const amina = data.cards.find((c) => c.pupil.id === kid.amina)!;
      const mathsRow = amina.numbers.subjects.find((s) => s.name === "Mathematics")!;
      // CA 1 18 + CA 2 17 = 35, Exam 52, total 87 A; class average (87 + 73 + 63) / 3 = 74.3.
      expect([mathsRow.caTotal, mathsRow.exam, mathsRow.total, mathsRow.grade, mathsRow.classAverage, mathsRow.highest]).toEqual([35, 52, 87, "A", 74.3, 87]);
      // Average of Mathematics 87 and English 70 = 78.5, total 157 of 200.
      expect([amina.numbers.average, amina.numbers.totalScore, amina.numbers.outOf, amina.numbers.grade]).toEqual([78.5, 157, 200, "A"]);
      expect(amina.comments.classTeacher).toBe("Amina works carefully.");
      expect(mathsRow.comment).toBe("Strong reasoning.");
      expect(amina.pupil).toMatchObject({ name: "Amina Okafor", gender: "Female", age: 10 });
    });

    it("attendance counts the half day: 1.5 days present", async () => {
      const data = await getClassCards(office, { armId: armA, termId, pupilId: kid.amina }, t.db);
      expect(data.cards).toHaveLength(1);
      const days = data.cards[0].attendance;
      expect(days.present).toBe(1.5);
      expect(days.absent).toBe(days.openDays - 1.5);
    });

    it("a class teacher previews their own class; a pupil not in the class is refused", async () => {
      expect((await getClassCards(teacher, { armId: armA }, t.db)).cards).toHaveLength(3);
      await expect(getClassCards(office, { armId: armA, pupilId: toddler }, t.db)).rejects.toThrow(InputError);
    });

    it("early years prints the rubric card", async () => {
      const data = await getClassCards(director, { armId: nursery }, t.db);
      expect(data.layout).toBe("early_years");
      expect(data.rubric.map((r) => r.label)).toEqual(["Emerging", "Developing", "Secure", "Exceeding"]);
      const row = data.cards[0].numbers.subjects[0];
      expect([row.name, row.rubricLevel, row.comment, row.grade]).toEqual(["Language and Literacy", 2, "Recognises most letter sounds.", ""]);
    });
  });

  describe("layouts per level", () => {
    it("the Administrator picks the landscape layout and groups subjects; the change is audited", async () => {
      const before = new Date();
      await saveReportSettings(
        admin,
        "primary",
        { layout: "landscape", subjects: [{ id: mathsId, group: "Numeracy", gradeOnly: false }, { id: englishId, group: "", gradeOnly: true }] },
        t.db,
      );
      const settings = await getReportSettings(admin, "primary", t.db);
      expect(settings.layout).toBe("landscape");
      expect(settings.subjects.map((s) => [s.name, s.group, s.gradeOnly])).toEqual([
        ["English", "", true],
        ["Mathematics", "Numeracy", false],
      ]);
      const data = await getClassCards(office, { armId: armA, pupilId: kid.amina }, t.db);
      expect(data.layout).toBe("landscape");
      // English is grade only now: the average is Mathematics alone.
      expect(data.cards[0].numbers.average).toBe(87);
      expect(data.cards[0].numbers.units.map((u) => u.name)).toEqual(["Numeracy"]);
      const [audit] = await withSchool(school, (tx) => tx.select().from(auditLog).orderBy(desc(auditLog.createdAt)).limit(1), t.db);
      expect(audit.createdAt >= before).toBe(true);
      expect(audit.action).toBe("report_layout.saved");
      expect(audit.newValue).toMatchObject({ layout: "Landscape", Mathematics: "Numeracy", English: "own row, grade only" });
    });

    it("each Figma layout can be chosen; early years and unknown layouts are refused", async () => {
      for (const layout of ["subject_comments", "classic"]) {
        await saveReportSettings(admin, "primary", { layout, subjects: [] }, t.db);
        expect((await getClassCards(office, { armId: armA }, t.db)).layout).toBe(layout);
      }
      await expect(saveReportSettings(admin, "early_years", { layout: "classic", subjects: [] }, t.db)).rejects.toThrow("Early years");
      await expect(saveReportSettings(admin, "primary", { layout: "popular", subjects: [] }, t.db)).rejects.toThrow("Choose a report card layout");
    });
  });

  describe("tenant isolation", () => {
    it("another school sees none of this school's layouts or cards", async () => {
      const rows = await withSchool(otherSchool, (tx) => tx.select().from(reportLayouts), t.db);
      expect(rows).toEqual([]);
      const own = await withSchool(school, (tx) => tx.select().from(reportLayouts), t.db);
      expect(own.length).toBeGreaterThan(0);
      await expect(getClassCards(otherAdmin, { armId: armA }, t.db)).rejects.toThrow(InputError);
      expect((await listReportClasses(otherAdmin, undefined, t.db).catch(() => ({ rows: [] }))).rows).toEqual([]);
    });

    it("another school cannot write a layout row for this school", async () => {
      await expect(
        withSchool(otherSchool, (tx) => tx.insert(reportLayouts).values({ schoolId: school, level: "junior_secondary", layout: "classic" }), t.db),
      ).rejects.toThrow();
    });
  });

  async function profileInput() {
    const p = await getProfile(admin, t.db);
    return {
      name: p.name,
      shortName: p.shortName,
      motto: p.motto,
      headName: p.headName,
      schoolType: p.schoolType,
      address: p.address,
      phone: p.phone,
      email: p.email,
      website: p.website,
      theme: p.theme,
      bankName: p.bankName,
      bankAccountName: p.bankAccountName,
      bankAccountNumber: p.bankAccountNumber,
    };
  }
});
