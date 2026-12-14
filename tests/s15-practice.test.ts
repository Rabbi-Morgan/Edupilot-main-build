// S15 Edupilot Practice. Plan acceptance: "import 200 questions with 5 invalid rows reported;
// an enrolled pupil lands in practice without a second login". Also: the question rules and
// maths check, editor-only services, password sign-in and lock, reset links, practice mode
// with instant feedback (and no answer before answering), flags, the school link's checks,
// and that the school app's restricted role cannot read the central practice tables.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { addGuardianAccounts } from "@/features/users/service";
import { eq } from "drizzle-orm";
import { classArms, practiceAccounts, practiceQuestions, users } from "@/db/schema";
import { withSchool } from "@/db/tenant";
import { ForbiddenError, type Actor } from "@/features/permissions/actor";
import { NotYourChildError } from "@/features/portal/children";
import {
  createToken,
  findPracticeUser,
  makeEditor,
  requestReset,
  resetPassword,
  signIn,
  signUp,
  chooseFormat,
  type PracticeUser,
} from "@/features/practice/accounts";
import { bankStats, closeReports, listQuestions, saveQuestion, setStatus } from "@/features/practice/bank";
import { listFormats, saveFormat } from "@/features/practice/catalogue";
import { checkImport, checkRows, runImport } from "@/features/practice/import";
import { answeredQuestion, answerQuestion, flagQuestion, learnerHome, nextQuestion, topicsOf } from "@/features/practice/learn";
import { mathProblem, splitMath } from "@/features/practice/math";
import { answerText, checkQuestion, isRight, NotEditorError, stemKey } from "@/features/practice/rules";
import { enterWithLink, listSchoolLinks, openPracticeForChild, practiceOpenFor, setSchoolLink } from "@/features/practice/school-link";
import { createPupil } from "@/features/pupils/pupils";
import { createClass } from "@/features/setup/classes";
import { createSession } from "@/features/setup/terms";
import { InputError } from "@/lib/input-error";
import { toCsv } from "@/lib/csv";
import { actorFor, createSchool, createUser } from "./helpers/fixtures";
import { createTestDatabase, type TestDatabase } from "./helpers/test-database";

const HEADER = ["exam", "subject", "topic", "level", "type", "question", "option_a", "option_b", "option_c", "option_d", "option_e", "answer", "explanation", "passage_title", "passage_text"];

// 200 questions; rows 10, 50, 90, 130 and 170 (questions, not spreadsheet rows) are broken.
function twoHundred(): string {
  const rows: string[][] = [];
  for (let i = 1; i <= 200; i++) {
    const row = ["BECE", "Mathematics", `Topic ${(i % 4) + 1}`, "easy", "single", `Question ${i}: what is ${i} + 1?`, `${i}`, `${i + 1}`, `${i + 2}`, `${i + 3}`, "", "B", `${i} and one more is ${i + 1}.`, "", ""];
    if (i === 10) row[11] = "";
    if (i === 50) row[9] = "";
    if (i === 90) row[0] = "JAMB";
    if (i === 130) row[4] = "essay";
    if (i === 170) row[5] = "Simplify $\\frac{1}{$ please";
    rows.push(row);
  }
  return toCsv([HEADER, ...rows]);
}

const known = () => ({ formats: [{ id: "f-bece", name: "BECE" }], stems: new Map<string, number>(), passages: new Set<string>() });

describe("question rules (no database)", () => {
  const base = { subject: "Maths", topic: "Fractions", level: "easy", type: "single", stem: "Which is 3/4?", options: ["3/8", "4/6", "6/8", "6/12", ""], answer: "C", explanation: "" };

  it("accepts each of the four types", () => {
    expect(checkQuestion(base)).toMatchObject({ ok: true, question: { correct: [2], options: ["3/8", "4/6", "6/8", "6/12"] } });
    expect(checkQuestion({ ...base, type: "multiple", answer: "a, c" })).toMatchObject({ ok: true, question: { correct: [0, 2] } });
    expect(checkQuestion({ ...base, type: "true_false", options: [], answer: "False" })).toMatchObject({ ok: true, question: { correct: [1], options: [] } });
    expect(checkQuestion({ ...base, type: "fill_in", options: [], answer: "Abuja| abuja city " })).toMatchObject({ ok: true, question: { accepted: ["Abuja", "abuja city"] } });
  });

  it("explains what is wrong", () => {
    const problem = (over: Partial<typeof base>) => {
      const r = checkQuestion({ ...base, ...over });
      return r.ok ? null : r.problem;
    };
    expect(problem({ answer: "" })).toBe("answer key missing");
    expect(problem({ options: ["a", "b", "c", "", ""] })).toBe("only 3 options");
    expect(problem({ options: ["a", "", "c", "d"] })).toBe("an option in the middle is empty");
    expect(problem({ answer: "E" })).toContain("is not one of the options");
    expect(problem({ answer: "A,B" })).toBe("multiple choice needs exactly one answer letter");
    expect(problem({ type: "multiple", answer: "A" })).toContain("two or more");
    expect(problem({ type: "essay" })).toContain("type must be");
    expect(problem({ level: "tricky" })).toContain("level must be");
    expect(problem({ stem: "Find $x^2" })).toBe("question: a $ sign is not closed");
    expect(problem({ stem: "Find $x^{2$" })).toContain("could not be read");
  });

  it("marks answers, ignoring case and spaces in typed ones", () => {
    const single = { type: "single" as const, correct: [2], accepted: [] };
    expect(isRight(single, [2])).toBe(true);
    expect(isRight(single, [1])).toBe(false);
    const multi = { type: "multiple" as const, correct: [0, 2], accepted: [] };
    expect(isRight(multi, [2, 0])).toBe(true);
    expect(isRight(multi, [0])).toBe(false);
    expect(isRight(multi, [0, 1, 2])).toBe(false);
    const typed = { type: "fill_in" as const, correct: [], accepted: ["Abuja"] };
    expect(isRight(typed, "  abuja. ")).toBe(true);
    expect(isRight(typed, "")).toBe(false);
    expect(answerText(multi)).toBe("A and C");
  });

  it("splits maths from text and checks it with KaTeX", () => {
    expect(splitMath("a $x^2$ b \\$5")).toEqual([{ math: false, text: "a " }, { math: true, text: "x^2" }, { math: false, text: " b $5" }]);
    expect(mathProblem("Simplify $\\frac{6}{8}$")).toBeNull();
    expect(mathProblem("Simplify $\\frac{6}{$")).toContain("could not be read");
    expect(stemKey("What is 3/4 of 48?")).toBe(stemKey("what is 3 / 4 of 48"));
  });
});

describe("question import check (no database)", () => {
  it("reads 200 rows and reports exactly the 5 invalid ones with their row numbers", () => {
    const check = checkRows(twoHundred(), known());
    expect(check.total).toBe(200);
    expect(check.ready).toHaveLength(195);
    expect(check.errors).toBe(5);
    const errors = check.rows.filter((r) => r.status === "error").map((r) => [r.row, r.status === "error" ? r.problem : ""]);
    // Spreadsheet rows: the header is row 1, so question i is on row i + 1.
    expect(errors).toEqual([
      [11, "answer key missing"],
      [51, "only 3 options"],
      [91, 'exam "JAMB" is not on the Exam formats page'],
      [131, "type must be single, multiple, true_false or fill_in"],
      [171, 'question: the maths "\\frac{1}{" could not be read'],
    ]);
    expect(check.errorReport.split("\n")[0]).toContain("problem");
  });

  it("refuses a file without the template's header, and a repeated question", () => {
    expect(() => checkRows("name,age\nAmina,9", known())).toThrow(InputError);
    const twice = toCsv([HEADER, ["BECE", "Maths", "T", "easy", "true_false", "The sky is blue.", "", "", "", "", "", "True", "", "", ""], ["BECE", "Maths", "T", "easy", "true_false", "the sky is BLUE", "", "", "", "", "", "True", "", "", ""]]);
    expect(checkRows(twice, known()).rows[1]).toMatchObject({ status: "error", problem: "same question as row 2" });
  });
});

describe("Edupilot Practice (database)", () => {
  let t: TestDatabase;
  let editor: PracticeUser;
  let learner: PracticeUser;
  let school: string;
  let parent: Actor;
  let teacher: Actor;
  let admin: Actor;
  const kid: Record<string, string> = {};

  const user = async (id: string) => (await t.db.select().from(practiceAccounts).where(eq(practiceAccounts.id, id)))[0] as PracticeUser;

  beforeAll(async () => {
    t = await createTestDatabase();
    editor = await user(await makeEditor("Ada Editor", "editor@practice.test", t.db));
    school = (await createSchool(t.db, "s15-practice")).id;
    admin = await actorFor(t.db, await createUser(t.db, school, { email: "admin@t.ng", groups: ["administrator"] }));
    teacher = await actorFor(t.db, await createUser(t.db, school, { email: "teach@t.ng", groups: ["class_teacher"] }));
    await createSession(admin, { name: "2026/27", terms: [{ opensOn: "2026-09-14", closesOn: "2026-12-11" }, { opensOn: "2027-01-11", closesOn: "2027-04-02" }, { opensOn: "2027-04-26", closesOn: "2027-07-23" }] }, t.db);
    const jss3 = (await createClass(admin, { name: "JSS 3", level: "junior_secondary", arms: ["A"] }, t.db)).id;
    const arm = (await withSchool(school, (tx) => tx.select().from(classArms).where(eq(classArms.classId, jss3)), t.db))[0].id;
    const add = async (firstName: string, email: string) =>
      (await createPupil(admin, { firstName, lastName: "Yusuf", dateOfBirth: "2012-03-14", gender: "female", classArmId: arm, admissionDate: "", homeAddress: "", guardian: { fullName: `Parent of ${firstName}`, relationship: "Mother", phone: email === "yusuf@example.com" ? "08035550142" : "08035550999", email } }, t.db)).id;
    kid.amina = await add("Amina", "yusuf@example.com");
    kid.other = await add("Bola", "someone@example.com");
    // Parent accounts are made by the Administrator from guardians' emails (passwords change).
    await addGuardianAccounts(admin, t.db);
    const [parentUser] = await t.db.select().from(users).where(eq(users.email, "yusuf@example.com"));
    parent = await actorFor(t.db, parentUser);
  });

  afterAll(async () => {
    await t?.drop();
  });

  it("imports 200 rows: 195 questions In review as one batch, 5 errors skipped", async () => {
    const check = await checkImport(editor, twoHundred(), t.db);
    expect([check.valid, check.duplicates, check.errors]).toEqual([195, 0, 5]);
    const result = await runImport(editor, twoHundred(), "batch.csv", t.db);
    expect(result).toMatchObject({ number: 1, imported: 195, errors: 5 });
    const rows = await t.db.select().from(practiceQuestions);
    expect(rows).toHaveLength(195);
    expect(rows.every((q) => q.status === "in_review")).toBe(true);
    expect((await bankStats(editor, t.db)).inReview).toBe(195);
    // The same file again: every valid row is now a possible duplicate, held for review.
    expect((await checkImport(editor, twoHundred(), t.db)).duplicates).toBe(195);
  });

  it("keeps the practice team's pages to editors", async () => {
    const outsider = await user((await t.db.insert(practiceAccounts).values({ fullName: "Kemi Ade" }).returning())[0].id);
    await expect(checkImport(outsider, twoHundred(), t.db)).rejects.toThrow(NotEditorError);
    await expect(runImport(outsider, twoHundred(), "x.csv", t.db)).rejects.toThrow(NotEditorError);
    await expect(listQuestions(outsider, {}, t.db)).rejects.toThrow(NotEditorError);
    await expect(bankStats(outsider, t.db)).rejects.toThrow(NotEditorError);
    await expect(setStatus(outsider, crypto.randomUUID(), "live", t.db)).rejects.toThrow(NotEditorError);
    await expect(closeReports(outsider, crypto.randomUUID(), t.db)).rejects.toThrow(NotEditorError);
    await expect(saveFormat(outsider, null, { name: "JAMB", category: "national", forClass: "SS 3" }, t.db)).rejects.toThrow(NotEditorError);
    await expect(setSchoolLink(outsider, school, true, t.db)).rejects.toThrow(NotEditorError);
    await expect(listSchoolLinks(outsider, new Date(), t.db)).rejects.toThrow(NotEditorError);
  });

  it("signs up with a password, refuses wrong ones and locks after five", async () => {
    await expect(signUp({ fullName: "Amina Yusuf", email: "amina@example.com", password: "short" }, t.db)).rejects.toThrow("at least 8");
    const token = await signUp({ fullName: "Amina Yusuf", email: "Amina@Example.com", password: "a long password" }, t.db);
    learner = (await findPracticeUser(token, t.db))!;
    expect(learner).toMatchObject({ fullName: "Amina Yusuf", email: "amina@example.com", role: "learner" });
    await expect(signUp({ fullName: "Again", email: "amina@example.com", password: "another password" }, t.db)).rejects.toThrow("already exists");

    const now = new Date("2026-12-10T10:00:00Z");
    expect(await signIn({ email: "amina@example.com", password: "a long password" }, now, t.db)).toBeTruthy();
    for (let i = 0; i < 5; i++) await expect(signIn({ email: "amina@example.com", password: "wrong guess" }, now, t.db)).rejects.toThrow("do not match");
    await expect(signIn({ email: "amina@example.com", password: "a long password" }, now, t.db)).rejects.toThrow("Too many");
    const later = new Date(now.getTime() + 16 * 60 * 1000);
    expect(await signIn({ email: "amina@example.com", password: "a long password" }, later, t.db)).toBeTruthy();
    await expect(signIn({ email: "nobody@example.com", password: "a long password" }, now, t.db)).rejects.toThrow("do not match");
  });

  it("resets a password with a link that works once and signs other devices out", async () => {
    const before = await signIn({ email: "amina@example.com", password: "a long password" }, new Date(), t.db);
    expect(await requestReset("nobody@example.com", t.db)).toBeNull();
    const reset = (await requestReset("amina@example.com", t.db))!;
    const fresh = await resetPassword(reset.token, "a new long password", t.db);
    expect(await findPracticeUser(fresh, t.db)).toMatchObject({ email: "amina@example.com" });
    expect(await findPracticeUser(before, t.db)).toBeNull();
    await expect(resetPassword(reset.token, "yet another password", t.db)).rejects.toThrow("expired or was already used");
  });

  it("practises live questions only, with feedback after answering", async () => {
    const bece = (await listFormats(t.db)).find((f) => f.name === "BECE")!;
    await chooseFormat(learner, bece.id, t.db);
    learner = { ...learner, formatId: bece.id };
    expect((await learnerHome(learner, t.db)).subjects).toEqual([]); // nothing live yet

    const id = await saveQuestion(editor, null, { formatId: bece.id, passageId: "", subject: "Mathematics", topic: "Fractions", level: "medium", type: "single", stem: "Which fraction is equal to $\\frac{3}{4}$?", options: ["3/8", "4/6", "6/8", "6/12", ""], answer: "C", explanation: "Multiply the top and the bottom by 2." }, t.db);
    await setStatus(editor, id, "live", t.db);
    expect((await topicsOf(learner, "Mathematics", t.db)).map((x) => [x.topic, x.live, x.answered])).toEqual([["Fractions", 1, 0]]);

    const q = (await nextQuestion(learner, "Mathematics", "Fractions", t.db))!;
    expect(q.id).toBe(id);
    expect(q.feedback).toBeNull(); // the right answer is not sent before an answer
    await expect(answerQuestion(learner, id, [], t.db)).rejects.toThrow("Choose an answer");
    expect(await answerQuestion(learner, id, [1], t.db)).toBe(false);
    expect((await answeredQuestion(learner, id, t.db))!.feedback).toMatchObject({ isCorrect: false, chosen: [1], correct: [2], answer: "C" });
    expect(await answerQuestion(learner, id, [2], t.db)).toBe(true);
    const home = await learnerHome(learner, t.db);
    expect(home.subjects).toEqual([{ subject: "Mathematics", live: 1, answered: 1 }]);
    expect(home.last).toMatchObject({ subject: "Mathematics", topic: "Fractions", answered: 1, live: 1 });

    await flagQuestion(learner, id, t.db);
    await flagQuestion(learner, id, t.db); // one open flag per learner
    expect((await bankStats(editor, t.db)).reported).toBe(1);
    expect(await closeReports(editor, id, t.db)).toBe(1);
    expect((await bankStats(editor, t.db)).reported).toBe(0);

    // Taken off live: practice no longer offers it.
    await setStatus(editor, id, "in_review", t.db);
    expect(await nextQuestion(learner, "Mathematics", "Fractions", t.db)).toBeNull();
    await expect(answerQuestion(learner, id, [2], t.db)).rejects.toThrow("no longer available");
  });

  it("an enrolled pupil lands in Practice from the parent portal without a second login", async () => {
    const now = new Date("2026-12-10T10:00:00Z");
    await expect(openPracticeForChild(parent, kid.amina, now, t.db)).rejects.toThrow("not open for your school");
    await setSchoolLink(editor, school, true, t.db);
    expect(await practiceOpenFor(school, t.db)).toBe(true);

    const url = await openPracticeForChild(parent, kid.amina, now, t.db);
    // S26: a full address (Practice has its own when ROOT_DOMAIN is set).
    expect(url).toMatch(/^https?:\/\/[^/]+\/practice\/enter\?token=/);
    const token = decodeURIComponent(url.split("token=")[1]);
    const session = (await enterWithLink(token, now, t.db))!;
    const pupil = (await findPracticeUser(session, t.db))!;
    expect(pupil).toMatchObject({ fullName: "Amina Yusuf", schoolId: school, className: "JSS 3A", role: "learner", email: null });
    expect(await enterWithLink(token, now, t.db)).toBeNull(); // works once

    // The same pupil keeps one account; the link expires after 5 minutes.
    const again = decodeURIComponent((await openPracticeForChild(parent, kid.amina, now, t.db)).split("token=")[1]);
    expect(await enterWithLink(again, new Date(now.getTime() + 6 * 60 * 1000), t.db)).toBeNull();
    expect(await t.db.select().from(practiceAccounts).where(eq(practiceAccounts.schoolId, school))).toHaveLength(1);
    expect((await listSchoolLinks(editor, now, t.db)).find((s) => s.schoolId === school)).toMatchObject({ status: "linked", pupils: 1 });
  });

  it("only a parent, and only for their own child; a paused school stops links", async () => {
    const now = new Date();
    await expect(openPracticeForChild(parent, kid.other, now, t.db)).rejects.toThrow(NotYourChildError);
    await expect(openPracticeForChild(teacher, kid.amina, now, t.db)).rejects.toThrow(ForbiddenError);
    const pending = decodeURIComponent((await openPracticeForChild(parent, kid.amina, now, t.db)).split("token=")[1]);
    await setSchoolLink(editor, school, false, t.db);
    await expect(openPracticeForChild(parent, kid.amina, now, t.db)).rejects.toThrow("not open");
    expect(await enterWithLink(pending, now, t.db)).toBeNull();
    // A reset token is not a school link, and the other way round.
    const [account] = await t.db.select().from(practiceAccounts).where(eq(practiceAccounts.schoolId, school));
    await setSchoolLink(editor, school, true, t.db);
    const resetToken = await createToken(t.db, account.id, "reset", 5, now);
    expect(await enterWithLink(resetToken, now, t.db)).toBeNull();
  });

  it("the school app's restricted role cannot read the central practice tables", async () => {
    await expect(withSchool(school, (tx) => tx.select().from(practiceQuestions), t.db)).rejects.toThrow();
    await expect(withSchool(school, (tx) => tx.select().from(practiceAccounts), t.db)).rejects.toThrow();
  });
});
