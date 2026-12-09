// S13 role dashboards. Plan acceptance: "each role sees only its own widgets; numbers match the
// underlying records". Owner's choices: one home per person, combined by permission (the
// tiles follow the most senior role, teaching tables added for anyone who teaches); fees
// collected is shown as a share of the amount billed.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { classArms, invoices, terms } from "@/db/schema";
import { withSchool } from "@/db/tenant";
import { recordGateScan } from "@/features/attendance/gate";
import { attendanceDay } from "@/features/attendance/overview";
import { saveRegister } from "@/features/attendance/register";
import { getHome } from "@/features/dashboard/home";
import { feeSummary } from "@/features/dashboard/money";
import { greeting, homeKind, longDate, noticeChip, percentOf } from "@/features/dashboard/rules";
import { pupilNumbers, schoolDay } from "@/features/dashboard/school-day";
import { myTeaching } from "@/features/dashboard/teaching";
import { issueInvoices } from "@/features/fees/invoices";
import { saveFeeItem } from "@/features/fees/items";
import { recordPayment } from "@/features/fees/payments";
import { ForbiddenError, type Actor } from "@/features/permissions/actor";
import { createPupil } from "@/features/pupils/pupils";
import { saveSheet } from "@/features/results/sheets";
import { addSubject, createClass } from "@/features/setup/classes";
import { createSession, openTerm } from "@/features/setup/terms";
import { assignSubject, setClassTeacherArms } from "@/features/staff/assignments";
import { createStaff } from "@/features/staff/service";
import { actorFor, createSchool, createUser } from "./helpers/fixtures";
import { createTestDatabase, type TestDatabase } from "./helpers/test-database";

const MONDAY = "2026-12-07";
// Africa/Lagos (the default school time zone) is UTC+1 all year.
const at = (lagosTime: string, day = MONDAY) => new Date(`${day}T${lagosTime}:00+01:00`);
const labels = (home: { tiles: { label: string }[] }) => home.tiles.map((t) => t.label);
const tile = (home: { tiles: { label: string; value: string; note: string }[] }, label: string) => home.tiles.find((t) => t.label === label);

describe("dashboard rules (no database)", () => {
  it("greets by the school's clock", () => {
    expect(greeting("07:52")).toBe("Good morning");
    expect(greeting("12:00")).toBe("Good afternoon");
    expect(greeting("17:30")).toBe("Good evening");
  });

  it("writes the long date and percentages like Figma", () => {
    expect(longDate("2026-12-07")).toBe("Monday 7 December 2026");
    expect(percentOf(330, 348)).toBe("94.8%");
    expect(percentOf(3, 4)).toBe("75%");
    expect(percentOf(5, 5)).toBe("100%");
    expect(percentOf(1, 0)).toBeNull();
  });

  it("shows the caring message state", () => {
    expect(noticeChip(undefined)).toEqual({ label: "Not sent", tone: "warning" });
    expect(noticeChip({ status: "sent", time: "11:05" })).toEqual({ label: "Sent 11:05", tone: "success" });
    expect(noticeChip({ status: "failed", time: "" }).tone).toBe("danger");
  });
});

describe("role dashboards", () => {
  let t: TestDatabase;
  let school: string;
  let otherSchool: string;
  let admin: Actor;
  let director: Actor;
  let office: Actor;
  let accountant: Actor;
  let teacher: Actor;
  let maths: Actor;
  let headTeacher: Actor;
  let gate: Actor;
  let parent: Actor;
  let otherAdmin: Actor;
  let armA: string;
  const kid: Record<string, string> = {};
  const subject: Record<string, string> = {};

  beforeAll(async () => {
    t = await createTestDatabase();
    school = (await createSchool(t.db, "s13-home")).id;
    otherSchool = (await createSchool(t.db, "s13-other")).id;
    const make = async (email: string, groups: string[], id = school) => actorFor(t.db, await createUser(t.db, id, { email, groups }));
    admin = await make("admin@t.ng", ["administrator"]);
    director = await make("head@t.ng", ["director"]);
    office = await make("office@t.ng", ["administration"]);
    accountant = await make("accounts@t.ng", ["accountant"]);
    teacher = await make("teach@t.ng", ["class_teacher"]);
    maths = await make("maths@t.ng", ["subject_teacher"]);
    // A Director who also teaches Science: one home, both sets of widgets.
    headTeacher = await make("vice@t.ng", ["director", "subject_teacher"]);
    gate = await make("gate@t.ng", ["gate_staff"]);
    parent = await make("parent@t.ng", ["parent"]);
    otherAdmin = await make("other@t.ng", ["administrator"], otherSchool);

    await createSession(
      admin,
      { name: "2026/27", terms: [{ opensOn: "2026-09-14", closesOn: "2026-12-11" }, { opensOn: "2027-01-04", closesOn: "2027-03-26" }, { opensOn: "2027-04-26", closesOn: "2027-07-16" }] },
      t.db,
    );
    const [first] = await withSchool(school, (tx) => tx.select().from(terms).where(eq(terms.number, 1)), t.db);
    await openTerm(admin, first.id, t.db);

    // Subjects first: a new pupil takes every subject of their level.
    for (const name of ["Mathematics", "English", "Science"]) subject[name] = (await addSubject(admin, { name, level: "primary" }, t.db)).id;
    const p4 = (await createClass(admin, { name: "Primary 4", level: "primary", arms: ["A"] }, t.db)).id;
    armA = (await withSchool(school, (tx) => tx.select().from(classArms).where(eq(classArms.classId, p4)), t.db))[0].id;
    let phone = 100;
    for (const name of ["Amina", "Bayo", "Chidi", "Daniel"]) {
      kid[name] = (
        await createPupil(
          admin,
          {
            firstName: name,
            lastName: "Okafor",
            dateOfBirth: "2017-03-14",
            gender: "female",
            classArmId: armA,
            admissionDate: "2026-09-14",
            homeAddress: "",
            guardian: { fullName: `Parent of ${name}`, relationship: "Mother", phone: `08035550${phone++}`, email: "" },
          },
          t.db,
        )
      ).id;
    }

    const staffFor = (actor: Actor, fullName: string) =>
      createStaff(admin, { fullName, category: "teaching", position: "", phone: "", email: "", status: "active", userId: actor.userId }, t.db);
    await setClassTeacherArms(admin, (await staffFor(teacher, "Tunde Balogun")).id, [armA], t.db);
    await assignSubject(admin, { staffId: (await staffFor(maths, "Funke Adeyemi")).id, subjectId: subject.Mathematics, armIds: [armA] }, t.db);
    await assignSubject(admin, { staffId: (await staffFor(headTeacher, "Anu Okafor")).id, subjectId: subject.Science, armIds: [armA] }, t.db);

    // Results: the class teacher submits English; the maths teacher keeps a draft with two comments.
    const rows = (comment: (name: string) => string) =>
      Object.entries(kid).map(([name, pupilId]) => ({ pupilId, marks: { ca1: "15", ca2: "15", exam: "40" }, rubricLevel: "", comment: comment(name) }));
    await saveSheet(teacher, { armId: armA, subjectId: subject.English, rows: rows(() => ""), submit: true }, t.db);
    await saveSheet(maths, { armId: armA, subjectId: subject.Mathematics, rows: rows((n) => (n === "Amina" || n === "Bayo" ? "Good work" : "")), submit: false }, t.db);

    // Fees: four invoices of ₦185,000; the office records Amina's transfer, not yet confirmed.
    await saveFeeItem(
      office,
      null,
      { name: "School fees", category: "Tuition", amount: "185000", blocksAccess: true, appliesTo: "all", levels: [], classIds: [], pupilIds: "", schedule: "term", allowInstalments: false, status: "active" },
      t.db,
    );
    await issueInvoices(accountant, first.id, at("10:00", "2026-09-21"), t.db);
    const [amina] = await withSchool(school, (tx) => tx.select().from(invoices).where(eq(invoices.pupilId, kid.Amina)), t.db);
    await recordPayment(office, { invoiceId: amina.id, reference: "GTB-882134417", amount: "185000", transferDate: "2026-12-04" }, at("08:00"), t.db);

    // Gate: three pupils in, one of them late (after 08:00); Daniel is absent.
    await recordGateScan(gate, { direction: "in", pupilIds: [kid.Amina, kid.Bayo] }, at("07:45"), t.db);
    await recordGateScan(gate, { direction: "in", pupilIds: [kid.Chidi] }, at("08:40"), t.db);
  }, 900_000);

  afterAll(async () => {
    await t?.drop();
  });

  it("picks the lead tiles from the most senior role", () => {
    expect(homeKind(director)).toBe("director");
    expect(homeKind(headTeacher)).toBe("director");
    expect(homeKind(accountant)).toBe("accountant");
    expect(homeKind(admin)).toBe("administrator");
    expect(homeKind(office)).toBe("administration");
    expect(homeKind(teacher)).toBe("class_teacher");
    expect(homeKind(maths)).toBe("subject_teacher");
    expect(homeKind(gate)).toBe("basic");
    expect(homeKind(parent)).toBe("basic");
  });

  it("Director: pupils, attendance, fees collected as a share of billed, approvals, attention list and gate", async () => {
    const home = await getHome(director, at("09:30"), t.db);
    expect(home.title).toMatch(/^Good morning, /);
    expect(home.subtitle).toContain("Monday 7 December 2026");
    expect(labels(home)).toEqual(["Total pupils", "Attendance today", "Fees collected", "Pending approvals"]);
    // Numbers match the records the full pages use.
    const day = await attendanceDay(director, null, at("09:30"), t.db);
    expect(tile(home, "Total pupils")?.value).toBe(String((await pupilNumbers(director, t.db)).total));
    expect(tile(home, "Total pupils")?.value).toBe("4");
    expect(tile(home, "Attendance today")).toMatchObject({ value: "75%", note: `${day.totals.present} present · ${day.totals.absent} absent · ${day.totals.late} late` });
    expect(tile(home, "Attendance today")?.note).toBe("3 present · 1 absent · 1 late");
    expect(tile(home, "Fees collected")).toMatchObject({ value: "₦0", note: "0% of billed" });
    expect(tile(home, "Pending approvals")).toMatchObject({ value: "1", note: "1 payment" });
    expect(home.attention?.map((a) => a.title)).toEqual(["Confirm bank transfer"]);
    expect(home.attention?.[0].detail).toContain("GTB-882134417");
    expect(home.gate).toEqual({ scanned: 3, expected: 4, late: 1, lateAfter: "08:00", notYet: 1 });
    expect(home.absentees).toBeNull();
    expect(home.revenue).toBeNull();
    expect(home.teaching).toBeNull();
  });

  it("Accountant: money tiles, payments to confirm and term revenue; no attendance or results", async () => {
    const home = await getHome(accountant, at("09:30"), t.db);
    expect(labels(home)).toEqual(["Awaiting confirmation", "Billed this term", "Collected", "Outstanding"]);
    expect(tile(home, "Awaiting confirmation")).toMatchObject({ value: "1", note: "₦185,000 in transfers" });
    expect(tile(home, "Billed this term")).toMatchObject({ value: "₦740,000", note: "4 invoices" });
    expect(tile(home, "Outstanding")).toMatchObject({ value: "₦740,000", note: "4 pupils" });
    expect(home.claims?.canConfirm).toBe(true);
    expect(home.claims?.rows.map((r) => [r.pupil, r.amount])).toEqual([["Amina Okafor", "₦185,000"]]);
    expect(home.revenue).toEqual([{ level: "primary", label: "Primary", billed: 740000, collected: 0, outstanding: 740000 }]);
    expect(home.gate).toBeNull();
    expect(home.absentees).toBeNull();
    expect(home.attention).toBeNull();
  });

  it("Administrator: absentees and the approval queue, never fees", async () => {
    const home = await getHome(admin, at("09:30"), t.db);
    expect(labels(home)).toEqual(["Absent today", "Notice not yet sent", "Results submitted", "Calendar drafts"]);
    expect(tile(home, "Absent today")).toMatchObject({ value: "1", note: "Of 4 expected" });
    expect(tile(home, "Notice not yet sent")?.value).toBe("1");
    expect(home.absentees?.map((a) => [a.name, a.mark, a.notice.label])).toEqual([["Daniel Okafor", "Absent", "Not sent"]]);
    expect(home.claims).toBeNull();
    expect(home.revenue).toBeNull();
    expect(await feeSummary(admin, at("09:30"), t.db)).toBeNull();
    expect(JSON.stringify(home)).not.toContain("₦");
  });

  it("Administration: sees payments waiting but cannot confirm them", async () => {
    const home = await getHome(office, at("09:30"), t.db);
    expect(labels(home)).toEqual(["Absent today", "Notice not yet sent", "Calendar drafts", "Payments to confirm"]);
    expect(tile(home, "Payments to confirm")).toMatchObject({ value: "1", note: "₦185,000 in transfers" });
    expect(home.claims?.canConfirm).toBe(false);
    expect(home.revenue).toBeNull();
    expect(home.primary?.label).toBe("Send absence notices");
  });

  it("Class teacher: own register, own absentees, scores due; the register tile clears once confirmed", async () => {
    const home = await getHome(teacher, at("09:30"), t.db);
    expect(home.subtitle).toBe("Primary 4A · Monday 7 December 2026");
    expect(labels(home)).toEqual(["Register to confirm", "Absent today", "Scores due", "Report cards"]);
    expect(tile(home, "Register to confirm")).toMatchObject({ value: "1", note: "Primary 4A" });
    expect(tile(home, "Absent today")).toMatchObject({ value: "1", note: "1 without a caring message" });
    // English is submitted; Mathematics (draft) and Science (not started) are still due.
    expect(tile(home, "Scores due")?.value).toBe("2");
    expect(tile(home, "Report cards")?.value).toBe("0 of 1");
    expect(home.teaching?.tasks[0]).toMatchObject({ subject: "Class register", status: { label: "To confirm" }, action: { primary: true } });
    expect(home.teaching?.absentees.map((a) => a.name)).toEqual(["Daniel Okafor"]);
    expect(home.claims).toBeNull();
    expect(home.gate).toBeNull();

    await saveRegister(teacher, { armId: armA, part: "morning", presentIds: [kid.Amina, kid.Bayo, kid.Chidi], confirm: true }, at("09:40"), t.db);
    const after = await getHome(teacher, at("09:45"), t.db);
    expect(tile(after, "Register to confirm")).toMatchObject({ value: "0", note: "All confirmed" });
  });

  it("Subject teacher: own sheets, submitted and comments; nothing from other teachers", async () => {
    const home = await getHome(maths, at("09:30"), t.db);
    expect(home.subtitle).toBe("Mathematics · Monday 7 December 2026");
    expect(labels(home)).toEqual(["Classes this term", "Scores due", "Submitted", "Comments"]);
    expect(home.tiles.map((x) => x.value)).toEqual(["1", "1", "0 of 1", "0 of 1"]);
    expect(home.teaching?.subjectComments).toEqual([
      expect.objectContaining({ armLabel: "Primary 4A", subjectName: "Mathematics", written: 2, pupils: 4 }),
    ]);
    expect(home.teaching?.tasks.map((r) => r.subject)).toEqual(["Mathematics"]);
    expect(home.teaching?.registers).toEqual([]);
  });

  it("A Director who teaches keeps the Director tiles and gets their own teaching table", async () => {
    const home = await getHome(headTeacher, at("09:30"), t.db);
    expect(labels(home)).toEqual(["Total pupils", "Attendance today", "Fees collected", "Pending approvals"]);
    expect(home.teaching?.tasks.map((r) => [r.className, r.subject, r.status.label])).toEqual([["Primary 4A", "Science", "Scores due"]]);
  });

  it("Gate staff and parents get no staff widgets; services refuse people without the permission", async () => {
    for (const actor of [gate, parent]) {
      const home = await getHome(actor, at("09:30"), t.db);
      expect(home.tiles).toEqual([]);
      expect([home.attention, home.gate, home.absentees, home.queue, home.claims, home.revenue, home.teaching]).toEqual([null, null, null, null, null, null, null]);
    }
    await expect(schoolDay(teacher, at("09:30"), t.db)).rejects.toThrow(ForbiddenError);
    await expect(schoolDay(accountant, at("09:30"), t.db)).rejects.toThrow(ForbiddenError);
    await expect(pupilNumbers(accountant, t.db)).rejects.toThrow(ForbiddenError);
    expect(await feeSummary(teacher, at("09:30"), t.db)).toBeNull();
    expect(await myTeaching(office, at("09:30"), t.db)).toBeNull();
  });

  it("another school's home shows none of this school's numbers or names", async () => {
    const home = await getHome(otherAdmin, at("09:30"), t.db);
    expect(home.absentees ?? []).toEqual([]);
    expect(home.queue ?? []).toEqual([]);
    expect(tile(home, "Absent today")?.value ?? "0").toBe("0");
    const text = JSON.stringify(home);
    for (const name of ["Amina", "Daniel", "Primary 4A", "GTB-882134417"]) expect(text).not.toContain(name);
  });
});
