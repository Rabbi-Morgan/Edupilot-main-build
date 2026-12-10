// S14 promotion and session rollover. Plan acceptance: "proposal from 3 complete terms and from
// 2 incomplete terms both compute correctly; applying moves pupils and keeps history".
// Owner's answers (docs/sprints/S14/paused.md): rules per level; approved terms only; repeat
// below the pass mark or below it in a required subject; the Director decides, with a reason;
// undo until locked or the next session's first term opens.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { and, eq } from "drizzle-orm";
import { auditLog, classApprovals, classArms, promotionPupils, pupilSubjects, pupils, subjectResults, subjects, terms, termSchemes } from "@/db/schema";
import { withSchool } from "@/db/tenant";
import { ForbiddenError, type Actor } from "@/features/permissions/actor";
import { applyPromotion, lockPromotion, undoPromotion } from "@/features/promotion/apply";
import { promotionHistory } from "@/features/promotion/history";
import { makeProposal } from "@/features/promotion/proposal";
import { confirmClass, getClassReview, getPromotion, setNextArm, setOutcome } from "@/features/promotion/review";
import { defaultArm, finalOutcome, mayUndo, termAverage, termsNote, yearlyResult } from "@/features/promotion/rules";
import { getPromotionRules, saveLevelRule, saveStep } from "@/features/promotion/settings";
import { createPupil } from "@/features/pupils/pupils";
import { addSubject, createClass } from "@/features/setup/classes";
import { createSession } from "@/features/setup/terms";
import { InputError } from "@/lib/input-error";
import { actorFor, createSchool, createUser } from "./helpers/fixtures";
import { createTestDatabase, type TestDatabase } from "./helpers/test-database";

const term = (...subjects: [string, number | null, boolean?][]) => ({
  subjects: subjects.map(([subjectId, total, gradeOnly]) => ({ subjectId, total, gradeOnly: gradeOnly ?? false })),
});

describe("promotion sums (no database)", () => {
  it("averages a term like the report card, leaving out grade-only subjects", () => {
    expect(termAverage(term(["m", 80], ["e", 70], ["art", 10, true]))).toBe(75);
    expect(termAverage(term(["m", null]))).toBeNull();
  });

  it("uses every approved term when all three are there", () => {
    const r = yearlyResult({ terms: [term(["m", 80]), term(["m", 70]), term(["m", 60])], passMark: 50, required: [], scored: true });
    expect(r).toEqual({ average: 70, termsUsed: 3, belowRequired: [], suggested: "promote" });
  });

  it("uses only the approved terms when there are two", () => {
    const r = yearlyResult({ terms: [term(["m", 45]), term(["m", 50])], passMark: 50, required: [], scored: true });
    expect(r.average).toBe(47.5);
    expect(r.termsUsed).toBe(2);
    expect(r.suggested).toBe("repeat");
    expect(termsNote(2)).toBe("Based on 2 of 3 terms");
    expect(termsNote(3)).toBe("All 3 terms");
  });

  it("suggests repeat below the pass mark in a required subject", () => {
    const r = yearlyResult({
      terms: [term(["m", 30], ["e", 90]), term(["m", 40], ["e", 90])],
      passMark: 50,
      required: [{ id: "m", name: "Mathematics" }],
      scored: true,
    });
    expect(r.average).toBe(62.5);
    expect(r.belowRequired).toEqual(["Mathematics"]);
    expect(r.suggested).toBe("repeat");
  });

  it("needs a decision with no approved term, or in early years", () => {
    expect(yearlyResult({ terms: [], passMark: 50, required: [], scored: true }).suggested).toBe("decide");
    expect(yearlyResult({ terms: [term(["m", 90])], passMark: 50, required: [], scored: false }).suggested).toBe("decide");
  });

  it("follows the Director's decision, keeps arm names, and stops undo at the right time", () => {
    expect(finalOutcome({ suggested: "repeat", decision: "promote" })).toBe("promote");
    expect(finalOutcome({ suggested: "decide", decision: null })).toBe("decide");
    expect(defaultArm("B", [{ id: "1", name: "A" }, { id: "2", name: "B" }])).toBe("2");
    expect(defaultArm("Science", [{ id: "1", name: "A" }])).toBe("1");
    expect(mayUndo("applied", "upcoming")).toBe(true);
    expect(mayUndo("applied", "open")).toBe(false);
    expect(mayUndo("locked", "upcoming")).toBe(false);
  });
});

describe("promotion", () => {
  let t: TestDatabase;
  let school: string;
  let other: string;
  let admin: Actor;
  let director: Actor;
  let office: Actor;
  let management: Actor;
  let teacher: Actor;
  let otherAdmin: Actor;
  const arm: Record<string, string> = {};
  const kid: Record<string, string> = {};
  const subject: Record<string, string> = {};
  let termIds: string[] = [];

  const exam = [{ key: "exam", name: "Exam", max: 100 }];

  async function score(pupil: string, armId: string, termNumber: number, marks: Record<string, number>) {
    await withSchool(
      school,
      (tx) =>
        tx.insert(subjectResults).values(
          Object.entries(marks).map(([name, mark]) => ({
            schoolId: school,
            termId: termIds[termNumber - 1],
            pupilId: kid[pupil],
            subjectId: subject[name],
            classArmId: arm[armId],
            marks: { exam: mark },
          })),
        ),
      t.db,
    );
  }
  const approve = (armId: string, termNumber: number) =>
    withSchool(school, (tx) => tx.insert(classApprovals).values({ schoolId: school, termId: termIds[termNumber - 1], classArmId: arm[armId] }), t.db);
  const setTerm = (number: number, status: "open" | "closed") =>
    withSchool(school, (tx) => tx.update(terms).set({ status }).where(eq(terms.id, termIds[number - 1])), t.db);
  const pupilRow = async (name: string) => (await withSchool(school, (tx) => tx.select().from(pupils).where(eq(pupils.id, kid[name])), t.db))[0];
  const row = async (name: string) =>
    (await withSchool(school, (tx) => tx.select().from(promotionPupils).where(eq(promotionPupils.pupilId, kid[name])), t.db))[0];

  beforeAll(async () => {
    t = await createTestDatabase();
    school = (await createSchool(t.db, "s14-promo")).id;
    other = (await createSchool(t.db, "s14-other")).id;
    const make = async (email: string, groups: string[], id = school) => actorFor(t.db, await createUser(t.db, id, { email, groups }));
    admin = await make("admin@t.ng", ["administrator"]);
    director = await make("head@t.ng", ["director"]);
    office = await make("office@t.ng", ["administration"]);
    management = await make("vp@t.ng", ["management"]);
    teacher = await make("teach@t.ng", ["class_teacher"]);
    otherAdmin = await make("other@t.ng", ["administrator"], other);

    await createSession(
      admin,
      { name: "2026/27", terms: [{ opensOn: "2026-09-14", closesOn: "2026-12-11" }, { opensOn: "2027-01-04", closesOn: "2027-03-26" }, { opensOn: "2027-04-26", closesOn: "2027-07-16" }] },
      t.db,
    );
    termIds = (await withSchool(school, (tx) => tx.select().from(terms).orderBy(terms.number), t.db)).map((r) => r.id);
    await setTerm(1, "closed");
    await setTerm(2, "closed");
    await setTerm(3, "open");
    // One exam out of 100 for every term and level, so a mark is the total.
    await withSchool(
      school,
      (tx) =>
        tx.insert(termSchemes).values(
          termIds.flatMap((termId) =>
            (["primary", "junior_secondary", "senior_secondary"] as const).map((level) => ({ schoolId: school, termId, level, components: exam, bands: [], passMark: 40 })),
          ),
        ),
      t.db,
    );

    for (const [name, level] of [["Mathematics", "primary"], ["English", "primary"], ["Basic Science", "junior_secondary"], ["Physics", "senior_secondary"]] as const) {
      subject[name] = (await addSubject(admin, { name, level }, t.db)).id;
    }
    const classArmIds = async (classId: string) => withSchool(school, (tx) => tx.select().from(classArms).where(eq(classArms.classId, classId)), t.db);
    for (const [name, level, arms] of [
      ["Primary 5", "primary", ["A", "B"]],
      ["Primary 6", "primary", ["A", "B"]],
      ["JSS 1", "junior_secondary", ["A"]],
      ["SS 3", "senior_secondary", ["Science"]],
    ] as const) {
      const id = (await createClass(admin, { name, level, arms: [...arms] }, t.db)).id;
      for (const a of await classArmIds(id)) arm[`${name.replace(" ", "")}${a.name}`] = a.id;
      arm[name] = id;
    }
    let phone = 100;
    for (const [name, armKey] of [["Amina", "Primary5A"], ["Bayo", "Primary5A"], ["Chidi", "Primary5A"], ["Dayo", "Primary6A"], ["Efe", "SS3Science"], ["Femi", "Primary5B"]]) {
      kid[name] = (
        await createPupil(
          admin,
          {
            firstName: name,
            lastName: "Okafor",
            dateOfBirth: "2015-03-14",
            gender: "female",
            classArmId: arm[armKey],
            admissionDate: "2026-09-14",
            homeAddress: "",
            guardian: { fullName: `Parent of ${name}`, relationship: "Mother", phone: `08035551${phone++}`, email: "" },
          },
          t.db,
        )
      ).id;
    }

    // Primary 5A: three approved terms.
    for (const n of [1, 2, 3]) {
      await score("Amina", "Primary5A", n, { Mathematics: 80, English: 70 + n });
      await score("Bayo", "Primary5A", n, { Mathematics: 30, English: 40 });
      await score("Chidi", "Primary5A", n, { Mathematics: 35, English: 95 });
      await approve("Primary5A", n);
    }
    // Primary 6A: terms 1 and 2 approved; term 3 entered but not approved, so it is left out.
    await score("Dayo", "Primary6A", 1, { Mathematics: 60, English: 60 });
    await score("Dayo", "Primary6A", 2, { Mathematics: 70, English: 70 });
    await score("Dayo", "Primary6A", 3, { Mathematics: 10, English: 10 });
    await approve("Primary6A", 1);
    await approve("Primary6A", 2);
    // SS 3: one approved term. Primary 5B (Femi): nothing approved, so the Director decides.
    await score("Efe", "SS3Science", 1, { Physics: 75 });
    await approve("SS3Science", 1);
    await score("Femi", "Primary5B", 1, { Mathematics: 90 });
  });

  afterAll(async () => {
    await t?.drop();
  });

  it("lets only the right people see and run promotion", async () => {
    await expect(getPromotion(teacher, t.db)).rejects.toBeInstanceOf(ForbiddenError);
    await expect(makeProposal(management, t.db)).rejects.toBeInstanceOf(ForbiddenError);
    expect(await getPromotion(management, t.db)).toMatchObject({ sessionName: "2026/27", run: null });
    await expect(saveLevelRule(office, { level: "primary", passMark: "50", requiredSubjectIds: [] }, t.db)).rejects.toBeInstanceOf(ForbiddenError);
    await expect(saveStep(office, arm["Primary 5"], arm["Primary 6"], t.db)).rejects.toBeInstanceOf(ForbiddenError);
  });

  it("keeps rules per level and where each class moves to", async () => {
    await expect(saveLevelRule(admin, { level: "primary", passMark: "120", requiredSubjectIds: [] }, t.db)).rejects.toBeInstanceOf(InputError);
    await expect(saveLevelRule(admin, { level: "primary", passMark: "50", requiredSubjectIds: [subject.Physics] }, t.db)).rejects.toThrow("this level only");
    await saveLevelRule(director, { level: "primary", passMark: "50", requiredSubjectIds: [subject.Mathematics] }, t.db);
    await expect(saveStep(admin, arm["Primary 5"], arm["Primary 5"], t.db)).rejects.toThrow("itself");
    await saveStep(admin, arm["Primary 5"], arm["Primary 6"], t.db);
    await saveStep(admin, arm["Primary 6"], arm["JSS 1"], t.db);
    await saveStep(admin, arm["SS 3"], "graduate", t.db);
    const rules = await getPromotionRules(office, t.db);
    expect(rules.levels.find((l) => l.level === "primary")).toMatchObject({ passMark: 50, requiredSubjectIds: [subject.Mathematics], stored: true });
    // Junior secondary still uses its report scheme's pass mark.
    expect(rules.levels.find((l) => l.level === "junior_secondary")).toMatchObject({ passMark: 40, stored: false });
    expect(rules.classes.find((c) => c.name === "SS 3")).toMatchObject({ graduates: true });
  });

  it("proposes from 3 complete terms and from 2 approved terms (plan acceptance)", async () => {
    expect(await makeProposal(office, t.db)).toEqual({ pupils: 6 });
    // Amina: Maths 80 and English 71/72/73 → 75.5, 76, 76.5 → 76.
    expect(await row("Amina")).toMatchObject({ average: 76, termsUsed: 3, suggested: "promote" });
    // Bayo: 35 every term, below 50.
    expect(await row("Bayo")).toMatchObject({ average: 35, termsUsed: 3, suggested: "repeat" });
    // Chidi: 65 overall but Mathematics (required) is 35.
    expect(await row("Chidi")).toMatchObject({ average: 65, belowRequired: ["Mathematics"], suggested: "repeat" });
    // Dayo: terms 1 and 2 only (60 and 70); the unapproved third term (10) is left out.
    expect(await row("Dayo")).toMatchObject({ average: 65, termsUsed: 2, suggested: "promote" });
    expect(await row("Efe")).toMatchObject({ average: 75, termsUsed: 1, suggested: "promote" });
    expect(await row("Femi")).toMatchObject({ average: null, termsUsed: 0, suggested: "decide" });
    // Default arms: 5A → 6A, repeaters stay in 5A, graduates have none... yet a row arm is kept.
    expect((await row("Amina")).toArmId).toBe(arm.Primary6A);
    expect((await row("Bayo")).toArmId).toBe(arm.Primary5A);

    const overview = (await getPromotion(director, t.db))!;
    expect(overview.sessionEnded).toBe(false);
    expect(overview.totals).toMatchObject({ pupils: 6, promote: 2, repeat: 2, decide: 1, graduate: 1 });
    const review = (await getClassReview(director, arm.Primary6A, t.db))!;
    expect(review.pupils[0]).toMatchObject({ name: "Dayo Okafor", termsNote: "Based on 2 of 3 terms" });
  });

  it("lets only the Director change an outcome, always with a reason", async () => {
    await expect(setOutcome(office, { pupilId: kid.Bayo, outcome: "promote", reason: "x" }, t.db)).rejects.toBeInstanceOf(ForbiddenError);
    await expect(setOutcome(director, { pupilId: kid.Bayo, outcome: "promote", reason: " " }, t.db)).rejects.toThrow("Add a reason");
    await setOutcome(director, { pupilId: kid.Bayo, outcome: "promote", reason: "Strong improvement in third term" }, t.db);
    expect(await row("Bayo")).toMatchObject({ decision: "promote", reason: "Strong improvement in third term", toArmId: arm.Primary6A });
    await setOutcome(director, { pupilId: kid.Femi, outcome: "repeat", reason: "Joined late; repeat to settle" }, t.db);
    const [audit] = await withSchool(school, (tx) => tx.select().from(auditLog).where(eq(auditLog.action, "promotion.outcome_changed")), t.db);
    expect(audit.oldValue).toMatchObject({ outcome: "repeat" });
  });

  it("lets management reshuffle arms and confirm a class", async () => {
    await expect(setNextArm(management, { pupilId: kid.Amina, armId: arm.Primary6B }, t.db)).rejects.toBeInstanceOf(ForbiddenError);
    await expect(setNextArm(office, { pupilId: kid.Amina, armId: arm.JSS1A }, t.db)).rejects.toThrow("arms listed");
    await setNextArm(office, { pupilId: kid.Amina, armId: arm.Primary6B }, t.db);
    await confirmClass(office, arm.Primary5A, t.db);
    expect((await getPromotion(office, t.db))!.arms.find((a) => a.id === arm.Primary5A)?.reviewed).toBe(true);
    // Updating the proposal keeps decisions and arms.
    await makeProposal(admin, t.db);
    expect(await row("Bayo")).toMatchObject({ decision: "promote", toArmId: arm.Primary6A });
    expect((await row("Amina")).toArmId).toBe(arm.Primary6B);
  });

  it("applies only after the third term closes and the next session exists", async () => {
    await expect(applyPromotion(office, t.db)).rejects.toBeInstanceOf(ForbiddenError);
    await expect(applyPromotion(director, t.db)).rejects.toThrow("third term");
    await setTerm(3, "closed");
    await expect(applyPromotion(director, t.db)).rejects.toThrow("next session");
    await createSession(
      admin,
      { name: "2027/28", terms: [{ opensOn: "2027-09-13", closesOn: "2027-12-10" }, { opensOn: "2028-01-03", closesOn: "2028-03-24" }, { opensOn: "2028-04-24", closesOn: "2028-07-14" }] },
      t.db,
    );
  });

  it("moves pupils and keeps history (plan acceptance)", async () => {
    const before = await withSchool(school, (tx) => tx.select().from(subjectResults).where(eq(subjectResults.pupilId, kid.Amina)), t.db);
    expect(await applyPromotion(director, t.db)).toEqual({ promoted: 3, repeated: 2, graduated: 1 });
    expect((await pupilRow("Amina")).classArmId).toBe(arm.Primary6B);
    expect((await pupilRow("Bayo")).classArmId).toBe(arm.Primary6A);
    expect((await pupilRow("Chidi")).classArmId).toBe(arm.Primary5A);
    expect((await pupilRow("Femi")).classArmId).toBe(arm.Primary5B);
    expect((await pupilRow("Dayo")).classArmId).toBe(arm.JSS1A);
    expect(await pupilRow("Efe")).toMatchObject({ status: "graduated", classArmId: arm.SS3Science });
    // A new level brings that level's subjects.
    const dayoSubjects = await withSchool(school, (tx) => tx.select().from(pupilSubjects).where(eq(pupilSubjects.pupilId, kid.Dayo)), t.db);
    expect(dayoSubjects.map((s) => s.subjectId)).toEqual([subject["Basic Science"]]);
    // History: results keep the arm they were entered in; the run keeps where pupils came from.
    const after = await withSchool(school, (tx) => tx.select().from(subjectResults).where(eq(subjectResults.pupilId, kid.Amina)), t.db);
    expect(after.map((r) => r.classArmId)).toEqual(before.map((r) => r.classArmId));
    expect(await row("Amina")).toMatchObject({ fromArmId: arm.Primary5A, appliedOutcome: "promote" });
    const history = await promotionHistory(management, t.db);
    expect(history[0]).toMatchObject({ from: "2026/27", to: "2027/28", status: "applied", graduated: 1 });
    expect(history[0].repeated.map((r) => r.name)).toEqual(["Chidi Okafor", "Femi Okafor"]);
    await expect(makeProposal(admin, t.db)).rejects.toThrow("Undo it first");
  });

  it("undoes until the Director locks it", async () => {
    await expect(undoPromotion(office, t.db)).rejects.toBeInstanceOf(ForbiddenError);
    await undoPromotion(director, t.db);
    expect(await pupilRow("Efe")).toMatchObject({ status: "active", classArmId: arm.SS3Science });
    expect((await pupilRow("Dayo")).classArmId).toBe(arm.Primary6A);
    const dayoSubjects = await withSchool(school, (tx) => tx.select().from(pupilSubjects).where(eq(pupilSubjects.pupilId, kid.Dayo)), t.db);
    expect(dayoSubjects.map((s) => s.subjectId).sort()).toEqual([subject.English, subject.Mathematics].sort());
    expect(await promotionHistory(director, t.db)).toEqual([]);

    await applyPromotion(director, t.db);
    await lockPromotion(director, t.db);
    await expect(undoPromotion(director, t.db)).rejects.toThrow("locked");
    expect((await promotionHistory(director, t.db))[0].status).toBe("locked");
  });

  it("keeps promotion inside its own school (tenant isolation)", async () => {
    expect(await getPromotion(otherAdmin, t.db)).toBeNull();
    const seen = await withSchool(other, (tx) => tx.select().from(promotionPupils), t.db);
    expect(seen).toHaveLength(0);
    // Writing a row for another school is refused by row-level security.
    const [mine] = await withSchool(school, (tx) => tx.select().from(promotionPupils).limit(1), t.db);
    await expect(
      withSchool(other, (tx) => tx.insert(promotionPupils).values({ ...mine, schoolId: school, pupilId: kid.Amina }), t.db),
    ).rejects.toThrow();
    const count = await withSchool(other, (tx) => tx.select().from(subjects).where(and(eq(subjects.schoolId, school))), t.db);
    expect(count).toHaveLength(0);
  });
});
