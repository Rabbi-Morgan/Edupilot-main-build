// Basic payroll (S23): who may do what (Accountant prepares and pays, Director views, the
// Administrator has nothing), the payroll switch, pay records with audit, a run whose totals
// match a hand calculation for 5 staff, held pay, the paid run locked, past runs unchanged,
// payslips by email, Add staff with a sign-in, and tenant isolation.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { desc, eq } from "drizzle-orm";
import { auditLog, payRecords, payrollLines, payrollRuns, schools, staff, users } from "@/db/schema";
import { withSchool } from "@/db/tenant";
import { devOutbox } from "@/features/email/send";
import { ForbiddenError, type Actor } from "@/features/permissions/actor";
import { maskAccount, monthLabel, monthStart, netPay, nextMonth, parsePayItems } from "@/features/payroll/rules";
import {
  getBankSchedule,
  getPayslip,
  getRun,
  listPayStructure,
  listRuns,
  markLinePaid,
  markRunPaid,
  savePayRecord,
  sendPayslip,
  setDeductions,
  setHeld,
  startRun,
} from "@/features/payroll/service";
import { lookupGateCode } from "@/features/attendance/gate";
import { getPrintStaffCards, getStaffCardsPage, printStaffCards, reportStaffCardLost } from "@/features/id-cards/staff-cards";
import { createStaff, createStaffWithSignIn, getStaff, setStaffPhoto, signInRoles, updateStaff } from "@/features/staff/service";
import { idCards } from "@/db/schema";
import { InputError } from "@/lib/input-error";
import { actorFor, createSchool, createUser } from "./helpers/fixtures";
import { createTestDatabase, type TestDatabase } from "./helpers/test-database";

describe("payroll rules", () => {
  it("net pay is basic plus allowances less deductions", () => {
    expect(netPay(210_000, [{ name: "Transport", amount: 15_000 }], [{ name: "Advance", amount: 20_000 }])).toBe(205_000);
    expect(netPay(70_000, [], [])).toBe(70_000);
  });
  it("reads months, masks accounts and reads typed lines", () => {
    expect(monthStart("2026-11")).toBe("2026-11-01");
    expect(() => monthStart("2026-13")).toThrow(InputError);
    expect(monthLabel("2026-11-01")).toBe("November 2026");
    expect(nextMonth("2026-12-01", "2027-03-05")).toBe("2027-01-01");
    expect(nextMonth(null, "2026-11-20")).toBe("2026-11-01");
    expect(maskAccount("0214824821")).toBe("****4821");
    expect(parsePayItems("Transport, 15,000\n\nHousing: ₦20000", "allowance")).toEqual([
      { name: "Transport", amount: 15_000 },
      { name: "Housing", amount: 20_000 },
    ]);
    expect(() => parsePayItems("Transport fifteen", "allowance")).toThrow(InputError);
  });
});

describe("payroll", () => {
  let t: TestDatabase;
  let school: string;
  let otherSchool: string;
  let accountant: Actor;
  let director: Actor;
  let admin: Actor;
  const ids: Record<string, string> = {};
  let runId: string;

  const person = async (fullName: string, position: string, status: "active" | "on_leave" | "left" = "active") =>
    (await createStaff(admin, { fullName, category: "teaching", position, phone: "", email: `${fullName.split(" ")[0].toLowerCase()}@t.ng`, status, userId: "" }, t.db)).id;
  const record = (staffId: string, basicSalary: string, allowances = "") =>
    savePayRecord(accountant, staffId, { basicSalary, allowances: parsePayItems(allowances, "allowance"), payDay: "Last working day", bankName: "First Bank", accountNumber: "0214824821", accountName: "" }, t.db);
  const lineOf = async (name: string) => (await getRun(accountant, runId, t.db)).lines.find((l) => l.staffName === name)!;

  beforeAll(async () => {
    t = await createTestDatabase();
    school = (await createSchool(t.db, "s23-pay")).id;
    otherSchool = (await createSchool(t.db, "s23-other")).id;
    // Payroll is off until the school asks (S19); this school has asked.
    await t.db.update(schools).set({ featurePayroll: true }).where(eq(schools.id, school));
    const make = async (email: string, groups: string[], id = school) => actorFor(t.db, await createUser(t.db, id, { email, groups }));
    accountant = await make("acc@t.ng", ["accountant"]);
    director = await make("head@t.ng", ["director"]);
    admin = await make("admin@t.ng", ["administrator"]);
    ids.tunde = await person("Tunde Balogun", "Class Teacher");
    ids.funke = await person("Funke Adeyemi", "Subject Teacher");
    ids.grace = await person("Grace Adeyemi", "Administrator");
    ids.musa = await person("Musa Ibrahim", "Gate officer");
    ids.mary = await person("Mary Etim", "Cleaner", "on_leave");
    ids.sunday = await person("Sunday Okon", "Driver"); // no pay record
    ids.left = await person("Bola Left", "Driver", "left");
  }, 900_000);

  afterAll(async () => {
    await t?.drop();
  });

  it("the Accountant prepares, the Director views, the Administrator has nothing", async () => {
    expect(accountant.permissions.has("payroll.manage")).toBe(true);
    expect(director.permissions.has("payroll.view")).toBe(true);
    expect(director.permissions.has("payroll.manage")).toBe(false);
    expect(admin.permissions.has("payroll.view") || admin.permissions.has("payroll.manage")).toBe(false);
    await expect(listPayStructure(director, t.db)).rejects.toBeInstanceOf(ForbiddenError);
    await expect(listRuns(admin, "2026-11-20", t.db)).rejects.toBeInstanceOf(ForbiddenError);
    await expect(record(ids.tunde, "1")).resolves.toBeUndefined();
    await expect(savePayRecord(director, ids.tunde, { basicSalary: "1", allowances: [], payDay: "", bankName: "", accountNumber: "", accountName: "" }, t.db)).rejects.toBeInstanceOf(ForbiddenError);
  });

  it("with the payroll switch off, nobody has payroll", async () => {
    const off = await createSchool(t.db, "s23-off");
    const offAccountant = await actorFor(t.db, await createUser(t.db, off.id, { email: "acc@off.ng", groups: ["accountant"] }));
    expect(offAccountant.permissions.has("payroll.manage")).toBe(false);
    await expect(listRuns(offAccountant, "2026-11-20", t.db)).rejects.toBeInstanceOf(ForbiddenError);
  });

  it("saves pay records with an audit record that masks the account", async () => {
    await expect(record(ids.tunde, "abc")).rejects.toBeInstanceOf(InputError);
    await expect(
      savePayRecord(accountant, ids.tunde, { basicSalary: "210000", allowances: [], payDay: "", bankName: "", accountNumber: "12345", accountName: "" }, t.db),
    ).rejects.toThrow("10-digit");
    await record(ids.tunde, "210000", "Transport, 15000");
    const [audit] = await withSchool(school, (tx) => tx.select().from(auditLog).orderBy(desc(auditLog.createdAt)).limit(1), t.db);
    expect(audit.action).toBe("payroll.pay_record_changed");
    expect(audit.newValue).toMatchObject({ basicSalary: 210_000, accountNumber: "****4821" });
    expect(JSON.stringify(audit)).not.toContain("0214824821");
    await record(ids.funke, "195,000", "Housing, 20000");
    await record(ids.grace, "₦260,000");
    await record(ids.musa, "95000");
    await record(ids.mary, "70000");
    await record(ids.left, "50000");
    const rows = await listPayStructure(accountant, t.db);
    expect(rows.map((r) => r.name)).not.toContain("Bola Left");
    expect(rows.find((r) => r.name === "Sunday Okon")?.basic).toBeNull();
    expect(rows.find((r) => r.name === "Tunde Balogun")?.account).toBe("****4821");
  });

  it("a run's totals match a hand calculation for 5 staff", async () => {
    runId = (await startRun(accountant, "2026-11", t.db)).id;
    await expect(startRun(accountant, "2026-11-01", t.db)).rejects.toThrow("already a November 2026 run");
    await setDeductions(accountant, (await lineOf("Tunde Balogun")).id, [{ name: "Salary advance", amount: 20_000 }], t.db);
    await setDeductions(accountant, (await lineOf("Musa Ibrahim")).id, [{ name: "Uniform", amount: 5_000 }], t.db);
    await expect(setDeductions(accountant, (await lineOf("Grace Adeyemi")).id, [{ name: "Too much", amount: 300_000 }], t.db)).rejects.toThrow("more than the pay");
    const { lines, totals } = await getRun(director, runId, t.db);
    // Tunde 210,000 + 15,000 − 20,000 = 205,000; Funke 195,000 + 20,000 = 215,000; Grace 260,000;
    // Musa 95,000 − 5,000 = 90,000; Mary on leave: held, not in the total. Sunday has no record;
    // Bola has left.
    expect(Object.fromEntries(lines.map((l) => [l.staffName, [l.netPay, l.status]]))).toEqual({
      "Funke Adeyemi": [215_000, "unpaid"],
      "Grace Adeyemi": [260_000, "unpaid"],
      "Mary Etim": [70_000, "held"],
      "Musa Ibrahim": [90_000, "unpaid"],
      "Tunde Balogun": [205_000, "unpaid"],
    });
    expect(totals).toEqual({ total: 770_000, paid: 0, unpaid: 4, held: 1 });
    const runs = await listRuns(director, "2026-11-20", t.db);
    expect(runs.stats).toEqual({ latestTotal: 770_000, onPayroll: 5, paidSoFar: 0, withoutRecord: 1 });
    expect(runs.next).toBe("2026-12-01");
    const bank = await getBankSchedule(accountant, runId, t.db);
    expect(bank.total).toBe(770_000);
    expect(bank.lines[0].accountNumber).toBe("0214824821");
    await expect(getBankSchedule(director, runId, t.db)).rejects.toBeInstanceOf(ForbiddenError);
  });

  it("pays one line, then the rest; the paid run is locked and held pay stays held", async () => {
    await markLinePaid(accountant, (await lineOf("Grace Adeyemi")).id, new Date("2026-11-27T10:00:00Z"), t.db);
    await expect(markLinePaid(accountant, (await lineOf("Mary Etim")).id, new Date(), t.db)).rejects.toThrow("held");
    await expect(markRunPaid(director, runId, new Date(), t.db)).rejects.toBeInstanceOf(ForbiddenError);
    expect(await markRunPaid(accountant, runId, new Date("2026-11-28T10:00:00Z"), t.db)).toBe(3);
    const { run, totals } = await getRun(director, runId, t.db);
    expect(run.status).toBe("paid");
    expect(totals).toMatchObject({ paid: 4, unpaid: 0, held: 1 });
    await expect(setHeld(accountant, (await lineOf("Mary Etim")).id, false, t.db)).rejects.toThrow("locked");
    const [audit] = await withSchool(school, (tx) => tx.select().from(auditLog).orderBy(desc(auditLog.createdAt)).limit(1), t.db);
    expect(audit.summary).toBe("Marked the November 2026 run paid: 3 staff, ₦510,000");
  });

  it("a later pay change does not alter the past run; payslips show and email the line", async () => {
    await record(ids.tunde, "250000");
    const tunde = await lineOf("Tunde Balogun");
    expect(tunde.basicSalary).toBe(210_000);
    const slip = await getPayslip(director, tunde.id, t.db);
    expect(slip.line.accountNumber).toBe("****4821");
    expect(slip.month).toBe("November 2026");
    await expect(sendPayslip(director, tunde.id, t.db)).rejects.toBeInstanceOf(ForbiddenError);
    expect(await sendPayslip(accountant, tunde.id, t.db)).toBe("tunde@t.ng");
    expect(devOutbox()[0]).toMatchObject({ to: "tunde@t.ng", subject: expect.stringContaining("November 2026") });
    expect(devOutbox()[0].text).toContain("Net pay: ₦205,000");
  });

  it("Add staff with a sign-in role invites the person (Administrator only)", async () => {
    const roles = await signInRoles(admin, t.db);
    expect(roles.map((r) => r.name)).not.toContain("Parent");
    const teacherGroup = roles.find((r) => r.name === "Class Teacher")!;
    expect(await signInRoles(accountant, t.db)).toEqual([]);
    const input = { fullName: "Ada Obi", category: "teaching", position: "Class Teacher", phone: "", email: "", status: "active", userId: "" };
    await expect(createStaffWithSignIn(admin, input, teacherGroup.id, t.db)).rejects.toThrow("email");
    const created = await createStaffWithSignIn(admin, { ...input, email: "ada@t.ng" }, teacherGroup.id, t.db);
    const [row] = await withSchool(school, (tx) => tx.select({ status: users.status, staffUser: staff.userId }).from(staff).innerJoin(users, eq(users.id, staff.userId)).where(eq(staff.id, created.id)), t.db);
    expect(row.status).toBe("invited");
    expect(devOutbox()[0].to).toBe("ada@t.ng");
  });

  it("gives each new staff member the next Staff ID and keeps start date and employment type", async () => {
    const tunde = await getStaff(admin, ids.tunde, t.db);
    const musa = await getStaff(admin, ids.musa, t.db);
    expect(tunde?.staffNumber).toMatch(/^[A-Z0-9]+-S-\d{4}$/);
    expect(Number(musa!.staffNumber.slice(-4)) - Number(tunde!.staffNumber.slice(-4))).toBe(3);
    await updateStaff(admin, ids.tunde, { fullName: "Tunde Balogun", category: "teaching", position: "Class Teacher", phone: "", email: "tunde@t.ng", status: "active", userId: "", startDate: "01/09/2021", employmentType: "part_time" }, t.db);
    expect(await getStaff(admin, ids.tunde, t.db)).toMatchObject({ startDate: "2021-09-01", employmentType: "part_time", staffNumber: tunde!.staffNumber });
    await expect(
      updateStaff(admin, ids.tunde, { fullName: "Tunde Balogun", category: "teaching", position: "", phone: "", email: "", status: "active", userId: "", employmentType: "forever" }, t.db),
    ).rejects.toThrow("employment type");
  });

  it("prints staff ID cards; the gate names a staff card; a lost card is refused", async () => {
    await setStaffPhoto(admin, ids.grace, Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]), t.db);
    await expect(getStaffCardsPage(accountant, t.db)).rejects.toBeInstanceOf(ForbiddenError);
    const page = await getStaffCardsPage(admin, t.db);
    expect(page.cards.map((c) => c.name)).not.toContain("Bola Left");
    expect(page.cards.find((c) => c.name === "Grace Adeyemi")).toMatchObject({ className: "Administrator", status: "not_printed", photoUrl: expect.stringContaining("/photo") });
    await printStaffCards(admin, [ids.grace], new Date(), t.db);
    const sheet = await getPrintStaffCards(admin, [ids.grace], t.db);
    expect(sheet.cards).toHaveLength(1);
    expect(sheet.cards[0].qrSvg).toContain("<svg");
    const [card] = await withSchool(school, (tx) => tx.select().from(idCards).where(eq(idCards.staffId, ids.grace)), t.db);
    expect(card.printCount).toBe(1);
    await expect(lookupGateCode(admin, `STAFF:${card.qrToken}`, new Date(), t.db)).rejects.toThrow("Staff card: Grace Adeyemi, Administrator");
    await reportStaffCardLost(admin, ids.grace, new Date(), t.db);
    await expect(lookupGateCode(admin, `STAFF:${card.qrToken}`, new Date(), t.db)).rejects.toThrow("reported lost");
    // The switch off: no staff cards either.
    await t.db.update(schools).set({ featureIdCards: false }).where(eq(schools.id, school));
    await expect(getStaffCardsPage(admin, t.db)).rejects.toBeInstanceOf(ForbiddenError);
    await t.db.update(schools).set({ featureIdCards: true }).where(eq(schools.id, school));
  });

  it("keeps payroll inside its school (RLS)", async () => {
    for (const table of [payRecords, payrollRuns, payrollLines]) {
      expect(await withSchool(otherSchool, (tx) => tx.select().from(table), t.db)).toHaveLength(0);
    }
    await expect(
      withSchool(otherSchool, (tx) => tx.insert(payrollRuns).values({ schoolId: school, month: "2027-01-01" }), t.db),
    ).rejects.toThrow();
  });
});
