// S16 Edupilot Practice mock exams. Plan acceptance: "timer expiry auto-submits; reused code
// is rejected; a mock result appears in the parent portal and teacher view". Also: the code,
// order and topic rules, the mock builder and codes are editor-only, one attempt per mock,
// answers are not sent before marking, tab leaves are counted, revoked codes stop working,
// who sees which result in the school app, and mock_results tenant isolation.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { addGuardianAccounts } from "@/features/users/service";
import { and, eq } from "drizzle-orm";
import {
  armClassTeachers,
  classArms,
  mockResults,
  practiceAccounts,
  practiceAttempts,
  practiceCodes,
  practiceFormats,
  practiceQuestions,
  staff,
  subjects,
  subjectTeachers,
  users,
} from "@/db/schema";
import { withSchool } from "@/db/tenant";
import { childMockResults, listPracticeResults } from "@/features/mock-results/service";
import { ForbiddenError, type Actor } from "@/features/permissions/actor";
import { NotYourChildError } from "@/features/portal/children";
import { makeEditor, signUp, findPracticeUser, type PracticeUser } from "@/features/practice/accounts";
import { examView, finishExpiredAttempts, recordTabLeave, saveAnswer, startAttempt, submitAttempt } from "@/features/practice/attempts";
import { createBatch, listBatches, redeemCode, revokeBatch, unlockedFormats } from "@/features/practice/codes";
import { isPastGrace, makeCode, minutesUsed, normaliseCode, pickPaper, secondsLeft, shuffle, topicScores, weakTopics } from "@/features/practice/mock-rules";
import { buildMock, listMocks, mocksFor, setMockStatus } from "@/features/practice/mocks";
import { attemptResult } from "@/features/practice/results";
import { NotEditorError } from "@/features/practice/rules";
import { openPracticeForChild, setSchoolLink } from "@/features/practice/school-link";
import { createPupil } from "@/features/pupils/pupils";
import { createClass } from "@/features/setup/classes";
import { InputError } from "@/lib/input-error";
import { actorFor, createSchool, createUser } from "./helpers/fixtures";
import { createTestDatabase, type TestDatabase } from "./helpers/test-database";

describe("mock rules (no database)", () => {
  it("makes codes that are easy to read and accepts them however they are typed", () => {
    for (let i = 0; i < 50; i++) expect(makeCode()).toMatch(/^EDU-[A-HJKMNP-Z2-9]{4}-[A-HJKMNP-Z2-9]{4}$/);
    expect(normaliseCode("edu 7k2m 9qx4")).toBe("EDU-7K2M-9QX4");
    expect(normaliseCode("7K2M9QX4")).toBe("EDU-7K2M-9QX4");
    expect(normaliseCode("EDU-7K2M")).toBeNull();
  });

  it("shuffles into a permutation and spreads a paper over the topics", () => {
    const items = [1, 2, 3, 4, 5, 6];
    expect(shuffle(items).sort()).toEqual(items);
    const bank = ["A", "B", "C"].flatMap((topic, t) => Array.from({ length: 10 }, (_, i) => ({ id: `${topic}${i}`, topic, number: t * 10 + i })));
    const paper = pickPaper(bank, 6);
    expect(paper).toHaveLength(6);
    for (const topic of ["A", "B", "C"]) expect(paper.filter((id) => id.startsWith(topic))).toHaveLength(2);
    const numbers = paper.map((id) => bank.find((q) => q.id === id)!.number);
    expect(numbers).toEqual([...numbers].sort((a, b) => a - b));
  });

  it("scores topics, best first, and names the weak ones", () => {
    const scores = topicScores([
      { topic: "Algebra", isCorrect: false },
      { topic: "Algebra", isCorrect: true },
      { topic: "Algebra", isCorrect: false },
      { topic: "Fractions", isCorrect: true },
    ]);
    expect(scores.map((s) => s.topic)).toEqual(["Fractions", "Algebra"]);
    expect(weakTopics(scores)).toEqual(["Algebra"]);
  });

  it("keeps time on the server's clock", () => {
    const start = new Date("2026-12-10T10:00:00Z");
    const end = new Date("2026-12-10T10:30:00Z");
    expect(secondsLeft(end, new Date("2026-12-10T10:29:30Z"))).toBe(30);
    expect(secondsLeft(end, new Date("2026-12-10T11:00:00Z"))).toBe(0);
    expect(isPastGrace(end, new Date("2026-12-10T10:30:20Z"))).toBe(false);
    expect(isPastGrace(end, new Date("2026-12-10T10:31:00Z"))).toBe(true);
    expect(minutesUsed(start, new Date("2026-12-10T11:00:00Z"), end)).toBe(30);
  });
});

describe("mock exams (database)", () => {
  let t: TestDatabase;
  let editor: PracticeUser;
  let outsider: PracticeUser;
  let amina: PracticeUser;
  let school: string;
  let otherSchool: string;
  let parent: Actor;
  let admin: Actor;
  let classTeacherA: Actor;
  let classTeacherB: Actor;
  let mathsTeacher: Actor;
  let englishTeacher: Actor;
  let bece: string;
  let mockA: string;
  let mockB: string;
  const kid: Record<string, string> = {};
  const codes: string[] = [];

  const practiceUser = async (id: string) => (await t.db.select().from(practiceAccounts).where(eq(practiceAccounts.id, id)))[0] as PracticeUser;

  beforeAll(async () => {
    t = await createTestDatabase();
    editor = await practiceUser(await makeEditor("Ada Editor", "editor@practice.test", t.db));
    const token = await signUp({ fullName: "Outside Pupil", email: "outside@example.com", password: "a-long-password" }, t.db);
    outsider = (await findPracticeUser(token, t.db))!;

    school = (await createSchool(t.db, "s16-mocks")).id;
    otherSchool = (await createSchool(t.db, "s16-other")).id;
    const make = async (email: string, groups: string[]) => actorFor(t.db, await createUser(t.db, school, { email, groups }));
    admin = await make("admin@t.ng", ["administrator"]);
    classTeacherA = await make("ct-a@t.ng", ["class_teacher"]);
    classTeacherB = await make("ct-b@t.ng", ["class_teacher"]);
    mathsTeacher = await make("maths@t.ng", ["subject_teacher"]);
    englishTeacher = await make("english@t.ng", ["subject_teacher"]);

    const jss3 = (await createClass(admin, { name: "JSS 3", level: "junior_secondary", arms: ["A", "B"] }, t.db)).id;
    const arms = await withSchool(school, (tx) => tx.select().from(classArms).where(eq(classArms.classId, jss3)), t.db);
    const armA = arms.find((a) => a.name === "A")!.id;
    const armB = arms.find((a) => a.name === "B")!.id;
    await withSchool(
      school,
      async (tx) => {
        const [maths] = await tx.insert(subjects).values({ schoolId: school, name: "Mathematics", level: "junior_secondary" }).returning();
        const [english] = await tx.insert(subjects).values({ schoolId: school, name: "English Language", level: "junior_secondary" }).returning();
        const person = async (actor: Actor) =>
          (await tx.insert(staff).values({ schoolId: school, staffNumber: `T-S-${actor.userId}`, fullName: actor.fullName, category: "teaching", userId: actor.userId }).returning())[0].id;
        await tx.insert(armClassTeachers).values({ schoolId: school, classArmId: armA, staffId: await person(classTeacherA) });
        await tx.insert(armClassTeachers).values({ schoolId: school, classArmId: armB, staffId: await person(classTeacherB) });
        await tx.insert(subjectTeachers).values({ schoolId: school, classArmId: armA, subjectId: maths.id, staffId: await person(mathsTeacher) });
        await tx.insert(subjectTeachers).values({ schoolId: school, classArmId: armA, subjectId: english.id, staffId: await person(englishTeacher) });
      },
      t.db,
    );
    const add = async (firstName: string, email: string, arm: string, phone: string) =>
      (await createPupil(admin, { firstName, lastName: "Yusuf", dateOfBirth: "2012-03-14", gender: "female", classArmId: arm, admissionDate: "", homeAddress: "", guardian: { fullName: `Parent of ${firstName}`, relationship: "Mother", phone, email } }, t.db)).id;
    kid.amina = await add("Amina", "yusuf@example.com", armA, "08035550142");
    kid.other = await add("Bola", "someone@example.com", armB, "08035550999");
    // Parent accounts are made by the Administrator from guardians' emails (passwords change).
    await addGuardianAccounts(admin, t.db);
    const [parentUser] = await t.db.select().from(users).where(eq(users.email, "yusuf@example.com"));
    parent = await actorFor(t.db, parentUser);

    // Amina arrives in Practice through her parent's button (S15).
    await setSchoolLink(editor, school, true, t.db);
    await openPracticeForChild(parent, kid.amina, new Date(), t.db);
    const [linked] = await t.db.select().from(practiceAccounts).where(eq(practiceAccounts.pupilId, kid.amina));
    amina = await practiceUser(linked.id);

    // 12 live BECE Mathematics questions: 6 Fractions, 6 Algebra; the answer is always C.
    [{ id: bece }] = await t.db.select({ id: practiceFormats.id }).from(practiceFormats).where(eq(practiceFormats.name, "BECE"));
    await t.db.insert(practiceQuestions).values(
      Array.from({ length: 12 }, (_, i) => ({
        formatId: bece,
        subject: "Mathematics",
        topic: i < 6 ? "Fractions" : "Algebra",
        level: "easy" as const,
        type: "single" as const,
        stem: `Question ${i + 1}`,
        options: ["w", "x", "y", "z"],
        correct: [2],
        explanation: `Because ${i + 1}.`,
        status: "live" as const,
      })),
    );
  });

  afterAll(async () => {
    await t?.drop();
  });

  it("lets only the practice team build mocks and make codes", async () => {
    const input = { formatId: bece, subject: "Mathematics", title: "Mock 1", questions: "10", minutes: "30" };
    await expect(buildMock(outsider, input, t.db)).rejects.toBeInstanceOf(NotEditorError);
    await expect(listMocks(amina, t.db)).rejects.toBeInstanceOf(NotEditorError);
    await expect(createBatch(outsider, { name: "X", formatId: bece, schoolId: "", label: "Pack", count: "1", validUntil: "2099-12-31" }, new Date(), t.db)).rejects.toBeInstanceOf(NotEditorError);
    await expect(listBatches(amina, new Date(), t.db)).rejects.toBeInstanceOf(NotEditorError);
  });

  it("builds a paper from live questions, spread over topics, as a draft", async () => {
    await expect(buildMock(editor, { formatId: bece, subject: "Mathematics", title: "Too big", questions: "40", minutes: "60" }, t.db)).rejects.toThrow("Only 12 live");
    mockA = await buildMock(editor, { formatId: bece, subject: "Mathematics", title: "Mock 1", questions: "10", minutes: "30" }, t.db);
    mockB = await buildMock(editor, { formatId: bece, subject: "Mathematics", title: "Mock 2", questions: "6", minutes: "20" }, t.db);
    const list = await listMocks(editor, t.db);
    expect(list.map((m) => [m.title, m.questions, m.status])).toEqual([
      ["Mock 1", 10, "draft"],
      ["Mock 2", 6, "draft"],
    ]);
    expect(await mocksFor(outsider, new Date(), t.db)).toEqual([]);
    await setMockStatus(editor, mockA, "live", t.db);
    await setMockStatus(editor, mockB, "live", t.db);
  });

  it("makes a batch of codes and keeps only their hashes", async () => {
    const now = new Date();
    await expect(createBatch(editor, { name: "old", formatId: bece, schoolId: "", label: "Pack", count: "5", validUntil: "2020-01-01" }, now, t.db)).rejects.toThrow("already past");
    await expect(createBatch(editor, { name: "nobody", formatId: bece, schoolId: "", label: "", count: "5", validUntil: "2099-12-31" }, now, t.db)).rejects.toThrow("Choose a school");
    const batch = await createBatch(editor, { name: "wis-2026-t1", formatId: bece, schoolId: school, label: "", count: "5", validUntil: "2099-12-31" }, now, t.db);
    expect(batch.name).toBe("WIS-2026-T1");
    expect(new Set(batch.codes).size).toBe(5);
    codes.push(...batch.codes);
    const stored = await t.db.select().from(practiceCodes);
    expect(stored).toHaveLength(5);
    expect(stored.some((c) => batch.codes.includes(c.codeHash))).toBe(false);
    await expect(createBatch(editor, { name: "WIS-2026-T1", formatId: bece, schoolId: school, label: "", count: "1", validUntil: "2099-12-31" }, now, t.db)).rejects.toThrow("already exists");
    const { stats } = await listBatches(editor, now, t.db);
    expect(stats).toMatchObject({ issued: 5, redeemed: 0, unused: 5 });
  });

  it("needs a code before a mock starts, and refuses a reused code", async () => {
    await expect(startAttempt(outsider, mockA, new Date(), t.db)).rejects.toThrow("Redeem a code");
    await expect(redeemCode(outsider, "EDU-12", new Date(), t.db)).rejects.toThrow("Codes look like");
    await expect(redeemCode(outsider, "EDU-AAAA-AAAA", new Date(), t.db)).rejects.toThrow("not found");
    expect(await redeemCode(outsider, codes[0].toLowerCase(), new Date(), t.db)).toMatchObject({ examName: "BECE", validUntil: "2099-12-31", schoolName: "School s16-mocks" });
    // Plan acceptance: a reused code is rejected.
    await expect(redeemCode(amina, codes[0], new Date(), t.db)).rejects.toThrow("already used");
    await expect(redeemCode(outsider, codes[0], new Date(), t.db)).rejects.toThrow("You already used");
    await expect(redeemCode(editor, codes[1], new Date(), t.db)).rejects.toBeInstanceOf(InputError);
    // A code redeemed after the batch's last day is refused.
    await expect(redeemCode(amina, codes[2], new Date("2100-01-02T12:00:00Z"), t.db)).rejects.toThrow("expired");
    await redeemCode(amina, codes[1], new Date(), t.db);
    expect((await unlockedFormats(t.db, amina.id)).get(bece)).toBe("2099-12-31");
    expect((await mocksFor(amina, new Date(), t.db)).map((m) => [m.title, m.unlockedUntil])).toEqual([
      ["Mock 1", "2099-12-31"],
      ["Mock 2", "2099-12-31"],
    ]);
  });

  it("gives each pupil their own order, one attempt per mock, and no answers before marking", async () => {
    const id = await startAttempt(outsider, mockA, new Date(), t.db);
    expect(await startAttempt(outsider, mockA, new Date(), t.db)).toBe(id);
    const [attempt] = await t.db.select().from(practiceAttempts).where(eq(practiceAttempts.id, id));
    expect(attempt.questionOrder).toHaveLength(10);
    for (const order of Object.values(attempt.optionOrders)) expect([...order].sort()).toEqual([0, 1, 2, 3]);
    const view = await examView(outsider, id, 1, new Date(), t.db);
    if (view.finished) throw new Error("should be running");
    expect(Object.keys(view.question)).not.toContain("correct");
    expect(JSON.stringify(view)).not.toContain("Because");
    await expect(examView(amina, id, 1, new Date(), t.db)).rejects.toBeInstanceOf(InputError);
  });

  it("marks answers given in the pupil's own option order, and counts tab leaves", async () => {
    const [attempt] = await t.db.select().from(practiceAttempts).where(and(eq(practiceAttempts.accountId, outsider.id), eq(practiceAttempts.mockId, mockA)));
    // Right answers (original option 2, wherever it is shown) for the first 7, wrong for 3.
    for (const [i, questionId] of attempt.questionOrder.entries()) {
      const shownRight = attempt.optionOrders[questionId].indexOf(2);
      const shown = i < 7 ? shownRight : (shownRight + 1) % 4;
      expect(await saveAnswer(outsider, attempt.id, questionId, [shown], i === 0, new Date(), t.db)).toBe(false);
    }
    expect(await recordTabLeave(outsider, attempt.id, t.db)).toBe(1);
    expect(await recordTabLeave(outsider, attempt.id, t.db)).toBe(2);
    await submitAttempt(outsider, attempt.id, new Date(), t.db);
    const result = await attemptResult(outsider, attempt.id, t.db);
    expect(result).toMatchObject({ score: 7, total: 10, flagged: 1, unanswered: 0, tabLeaves: 2, autoSubmitted: false });
    expect(result.review.filter((r) => r.result === "correct")).toHaveLength(7);
    await expect(attemptResult(amina, attempt.id, t.db)).rejects.toBeInstanceOf(InputError);
    // An outside pupil has no school: nothing is sent anywhere.
    expect(await t.db.select().from(mockResults)).toHaveLength(0);
  });

  it("submits by itself when the timer runs out (plan acceptance)", async () => {
    const start = new Date(Date.now() - 31 * 60 * 1000);
    const id = await startAttempt(amina, mockA, start, t.db);
    const [attempt] = await t.db.select().from(practiceAttempts).where(eq(practiceAttempts.id, id));
    const first = attempt.questionOrder[0];
    await saveAnswer(amina, id, first, [attempt.optionOrders[first].indexOf(2)], false, new Date(start.getTime() + 60 * 1000), t.db);
    // Past the time and the grace: the late answer is not saved and the mock is submitted.
    const late = attempt.questionOrder[1];
    expect(await saveAnswer(amina, id, late, [attempt.optionOrders[late].indexOf(2)], false, new Date(), t.db)).toBe(true);
    const [done] = await t.db.select().from(practiceAttempts).where(eq(practiceAttempts.id, id));
    expect(done.autoSubmitted).toBe(true);
    expect(done.submittedAt?.getTime()).toBe(attempt.endsAt.getTime());
    expect(done.score).toBe(1);
    expect(await examView(amina, id, 1, new Date(), t.db)).toEqual({ finished: true });
  });

  it("submits mocks left open with the page closed (/jobs/tick)", async () => {
    const id = await startAttempt(amina, mockB, new Date(Date.now() - 60 * 60 * 1000), t.db);
    expect(await finishExpiredAttempts(new Date(), t.db)).toBe(1);
    const [done] = await t.db.select().from(practiceAttempts).where(eq(practiceAttempts.id, id));
    expect([done.autoSubmitted, done.score]).toEqual([true, 0]);
    expect(await finishExpiredAttempts(new Date(), t.db)).toBe(0);
  });

  it("sends a linked pupil's results to the parent portal (plan acceptance)", async () => {
    const rows = await childMockResults(parent, kid.amina, t.db);
    // Newest first: Mock 1 ran out a minute ago, Mock 2 forty minutes ago.
    expect(rows.map((r) => [r.mockTitle, r.score, r.total])).toEqual([
      ["Mock 1", 1, 10],
      ["Mock 2", 0, 6],
    ]);
    expect(rows[0].weakTopics.length).toBeGreaterThan(0);
    await expect(childMockResults(parent, kid.other, t.db)).rejects.toBeInstanceOf(NotYourChildError);
  });

  it("shows results to teachers of the class or subject, and to management (plan acceptance)", async () => {
    const names = async (actor: Actor) => (await listPracticeResults(actor, t.db)).rows.map((r) => `${r.pupilName} ${r.mockTitle}`);
    expect(await names(classTeacherA)).toEqual(["Amina Yusuf Mock 1", "Amina Yusuf Mock 2"]);
    expect(await names(mathsTeacher)).toHaveLength(2);
    expect(await names(admin)).toHaveLength(2);
    expect(await names(englishTeacher)).toEqual([]);
    expect(await names(classTeacherB)).toEqual([]);
    const summary = await listPracticeResults(admin, t.db);
    expect(summary).toMatchObject({ examsSat: 2, pupilsActive: 1 });
    await expect(listPracticeResults(parent, t.db)).rejects.toBeInstanceOf(ForbiddenError);
  });

  it("keeps mock_results inside its own school (tenant isolation)", async () => {
    expect(await withSchool(school, (tx) => tx.select().from(mockResults), t.db)).toHaveLength(2);
    expect(await withSchool(otherSchool, (tx) => tx.select().from(mockResults), t.db)).toHaveLength(0);
    const [row] = await t.db.select().from(mockResults).limit(1);
    await expect(
      withSchool(otherSchool, (tx) => tx.insert(mockResults).values({ ...row, id: undefined, attemptId: crypto.randomUUID(), schoolId: school }), t.db),
    ).rejects.toThrow();
  });

  it("stops codes and their unlocks when a batch is revoked", async () => {
    const { batches } = await listBatches(editor, new Date(), t.db);
    await revokeBatch(editor, batches[0].id, new Date(), t.db);
    expect((await unlockedFormats(t.db, outsider.id)).size).toBe(0);
    await expect(redeemCode(outsider, codes[3], new Date(), t.db)).rejects.toThrow("withdrawn");
    await expect(setMockStatus(editor, mockA, "draft", t.db)).rejects.toThrow("stays live");
  });
});
