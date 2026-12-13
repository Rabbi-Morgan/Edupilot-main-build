// S9 fees and payments. Plan acceptance: "unpaid pupil is blocked on day 43 and unblocked by
// confirmation; installment pupil is never blocked; totals appear only for Accountant and
// Director". Also: permissions on the server (owner's choices), fraud controls, adjustments,
// receipts, the invoice and receipt emails with their switches, and tenant isolation for the
// six fee tables.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { and, eq } from "drizzle-orm";
import { auditLog, classArms, feeBlockOverrides, feeItems, instalmentPlans, invoiceLines, invoices, payments, terms } from "@/db/schema";
import { withSchool } from "@/db/tenant";
import { devOutbox } from "@/features/email/send";
import { addAdjustment, overrideFeeBlock, setInstalmentPlan } from "@/features/fees/adjustments";
import { blockedPupils, resultsHiddenFromParents } from "@/features/fees/block";
import { blockStartsOn, invoiceBlocks, overrideInForce, planOnSchedule } from "@/features/fees/block-rule";
import { getFeesHomeSummary, getFeesOverview, getInvoicePage, issueInvoices } from "@/features/fees/invoices";
import { getFeeSettings, listFeeItems, saveFeeItem, saveFeeSettings, type FeeItemInput } from "@/features/fees/items";
import { allocate, feeLinesNet, invoiceStatus, paidNowByLine, type LedgerLine } from "@/features/fees/ledger-calc";
import { naira, parseAmount } from "@/features/fees/money";
import { confirmPayment, recordPayment, rejectPayment, reversePayment } from "@/features/fees/payments";
import { getReceipt } from "@/features/fees/receipt";
import { ForbiddenError, type Actor } from "@/features/permissions/actor";
import { createPupil } from "@/features/pupils/pupils";
import { createClass } from "@/features/setup/classes";
import { setNotificationSwitch } from "@/features/setup/notifications";
import { createSession, openTerm } from "@/features/setup/terms";
import { InputError } from "@/lib/input-error";
import { actorFor, createSchool, createUser } from "./helpers/fixtures";
import { createTestDatabase, type TestDatabase } from "./helpers/test-database";

// Term opens Monday 14 September 2026 (day 1). Six weeks later, day 43 is 26 October.
const OPENS = "2026-09-14";
const at = (day: string) => new Date(`${day}T10:00:00Z`); // 11:00 in Lagos
const DAY_2 = at("2026-09-15");
const DAY_42 = at("2026-10-25");
const DAY_43 = at("2026-10-26");

describe("fee rules (no database)", () => {
  const unpaid = { termOpensOn: OPENS, blockingTotal: 185000, paid: [], plan: null };

  it("the block starts on day 43 with 6 weeks", () => {
    expect(blockStartsOn(OPENS, 6)).toBe("2026-10-26");
    expect(invoiceBlocks(unpaid, "2026-10-25", 6)).toBe(false);
    expect(invoiceBlocks(unpaid, "2026-10-26", 6)).toBe(true);
    expect(invoiceBlocks(unpaid, "2026-10-19", 5)).toBe(true); // a school setting
  });

  it("paying the school fees in full lifts it; a part payment does not", () => {
    expect(invoiceBlocks({ ...unpaid, paid: [{ amount: 185000, on: "2026-10-20" }] }, "2026-10-26", 6)).toBe(false);
    expect(invoiceBlocks({ ...unpaid, paid: [{ amount: 100000, on: "2026-10-20" }] }, "2026-10-26", 6)).toBe(true);
    expect(invoiceBlocks({ ...unpaid, blockingTotal: 0 }, "2026-10-26", 6)).toBe(false); // no school fees line
  });

  it("an instalment plan on schedule exempts; one missed instalment ends it for good", () => {
    const plan = [
      { dueOn: "2026-10-01", amount: 100000 },
      { dueOn: "2026-11-30", amount: 85000 },
    ];
    const first = [{ amount: 100000, on: "2026-09-30" }];
    expect(planOnSchedule(plan, first, "2026-11-15")).toBe(true);
    expect(invoiceBlocks({ ...unpaid, plan, paid: first }, "2026-11-15", 6)).toBe(false);
    // Due date of the second passed without payment.
    expect(invoiceBlocks({ ...unpaid, plan, paid: first }, "2026-12-01", 6)).toBe(true);
    // First instalment paid late: the exemption is gone even after catching up.
    const late = [{ amount: 100000, on: "2026-10-05" }];
    expect(planOnSchedule(plan, late, "2026-10-26")).toBe(false);
  });

  it("an override is in force until its last day", () => {
    expect(overrideInForce({ expiresOn: null }, "2027-01-01")).toBe(true);
    expect(overrideInForce({ expiresOn: "2026-11-01" }, "2026-11-01")).toBe(true);
    expect(overrideInForce({ expiresOn: "2026-11-01" }, "2026-11-02")).toBe(false);
    expect(overrideInForce(undefined, "2026-11-02")).toBe(false);
  });

  it("money pays school fees first, then the other lines in order", () => {
    const lines: LedgerLine[] = [
      { id: "books", kind: "fee", name: "Books", amount: 22000, blocksAccess: false, adjustsLineId: null },
      { id: "fees", kind: "fee", name: "School fees", amount: 185000, blocksAccess: true, adjustsLineId: null },
      { id: "sch", kind: "adjustment", name: "Scholarship", amount: -35000, blocksAccess: true, adjustsLineId: "fees" },
    ];
    const net = feeLinesNet(lines);
    expect(net.map((l) => [l.id, l.due])).toEqual([
      ["fees", 150000],
      ["books", 22000],
    ]);
    expect([...allocate(net, 160000)]).toEqual([
      ["fees", 150000],
      ["books", 10000],
    ]);
    expect([...paidNowByLine(net, 100000, 60000)]).toEqual([
      ["fees", 50000],
      ["books", 10000],
    ]);
  });

  it("statuses, amounts and naira", () => {
    expect(invoiceStatus(1000, 1000, "2026-10-01", "2026-12-01")).toBe("paid");
    expect(invoiceStatus(1000, 0, "2026-10-01", "2026-09-20")).toBe("unpaid");
    expect(invoiceStatus(1000, 400, "2026-10-01", "2026-09-20")).toBe("part_paid");
    expect(invoiceStatus(1000, 400, "2026-10-01", "2026-10-02")).toBe("overdue");
    expect(parseAmount("₦185,000")).toBe(185000);
    expect(() => parseAmount("185000.50")).toThrow(InputError);
    expect(() => parseAmount("0")).toThrow(InputError);
    expect(naira(185000)).toBe("₦185,000");
  });
});

describe("fees and payments", () => {
  let t: TestDatabase;
  let school: string;
  let otherSchool: string;
  let admin: Actor; // tech Administrator: no fees at all
  let director: Actor;
  let accountant: Actor;
  let accountant2: Actor;
  let office: Actor; // Administration
  let management: Actor;
  let parent: Actor;
  let otherAccountant: Actor;
  let termId: string;
  let schoolFeesId: string;
  const kid: Record<string, string> = {};
  const invoiceOf: Record<string, string> = {};

  const ITEM: FeeItemInput = {
    name: "School fees · Primary",
    category: "Tuition",
    amount: "185000",
    blocksAccess: true,
    appliesTo: "levels",
    levels: ["primary"],
    classIds: [],
    pupilIds: "",
    schedule: "term",
    allowInstalments: true,
    status: "active",
  };

  beforeAll(async () => {
    t = await createTestDatabase();
    school = (await createSchool(t.db, "s9-fees")).id;
    otherSchool = (await createSchool(t.db, "s9-other")).id;
    const make = async (email: string, groups: string[], id = school) => actorFor(t.db, await createUser(t.db, id, { email, groups }));
    admin = await make("admin@t.ng", ["administrator"]);
    director = await make("head@t.ng", ["director"]);
    accountant = await make("bursar@t.ng", ["accountant"]);
    accountant2 = await make("bursar2@t.ng", ["accountant"]);
    office = await make("office@t.ng", ["administration"]);
    management = await make("mgmt@t.ng", ["management"]);
    parent = await make("parent@t.ng", ["parent"]);
    otherAccountant = await make("other@t.ng", ["accountant"], otherSchool);

    await createSession(
      admin,
      { name: "2026/27", terms: [{ opensOn: OPENS, closesOn: "2026-12-11" }, { opensOn: "2027-01-04", closesOn: "2027-03-26" }, { opensOn: "2027-04-26", closesOn: "2027-07-16" }] },
      t.db,
    );
    const [first] = await withSchool(school, (tx) => tx.select().from(terms).where(eq(terms.number, 1)), t.db);
    termId = first.id;
    await openTerm(admin, termId, t.db);
    const p4 = (await createClass(admin, { name: "Primary 4", level: "primary", arms: ["A"] }, t.db)).id;
    const armA = (await withSchool(school, (tx) => tx.select().from(classArms).where(eq(classArms.classId, p4)), t.db))[0].id;

    let phone = 200;
    const add = async (firstName: string, email = "") =>
      (
        await createPupil(
          admin,
          {
            firstName,
            lastName: "Test",
            dateOfBirth: "2016-03-14",
            gender: "female",
            classArmId: armA,
            admissionDate: "",
            homeAddress: "",
            guardian: { fullName: `Parent of ${firstName}`, relationship: "Mother", phone: `08035552${phone++}`, email },
          },
          t.db,
        )
      ).id;
    kid.amina = await add("Amina", "amina.parent@example.com");
    kid.bayo = await add("Bayo");
    kid.chiamaka = await add("Chiamaka");
    kid.dayo = await add("Dayo");
  });

  afterAll(async () => {
    await t?.drop();
  });

  describe("fee items", () => {
    it("Administration, Director and Accountant set up fee items; the Administrator and Management cannot", async () => {
      schoolFeesId = await saveFeeItem(office, null, ITEM, t.db);
      await saveFeeItem(director, null, { ...ITEM, name: "Books", category: "Books", amount: "22000", blocksAccess: false, appliesTo: "all", schedule: "session", allowInstalments: false }, t.db);
      await saveFeeItem(accountant, null, { ...ITEM, name: "Uniform", amount: "18000", blocksAccess: false, appliesTo: "all", status: "draft", allowInstalments: false }, t.db);
      for (const actor of [admin, management, parent]) {
        await expect(saveFeeItem(actor, null, ITEM, t.db)).rejects.toThrow(ForbiddenError);
        await expect(listFeeItems(actor, t.db)).rejects.toThrow(ForbiddenError);
      }
      const list = await listFeeItems(accountant, t.db);
      expect(list.map((i) => [i.name, i.appliesToLabel, i.scheduleLabel])).toEqual([
        ["Books", "All pupils", "Once a session"],
        ["School fees · Primary", "Primary", "Each term"],
        ["Uniform", "All pupils", "Each term"],
      ]);
    });

    it("refuses bad input and audits changes", async () => {
      await expect(saveFeeItem(office, null, { ...ITEM, name: "" }, t.db)).rejects.toThrow(InputError);
      await expect(saveFeeItem(office, null, { ...ITEM, amount: "abc" }, t.db)).rejects.toThrow(InputError);
      await expect(saveFeeItem(office, null, { ...ITEM, appliesTo: "pupils", pupilIds: "NOPE/1" }, t.db)).rejects.toThrow("NOPE/1");
      const rows = await withSchool(school, (tx) => tx.select().from(auditLog).where(eq(auditLog.action, "fee_item.created")), t.db);
      expect(rows).toHaveLength(3);
    });

    it("fee settings: 6 weeks by default, changed by fee item editors only", async () => {
      expect((await getFeeSettings(office, t.db)).weeks).toBe(6);
      await expect(saveFeeSettings(admin, { weeks: "4", dueDays: "14" }, t.db)).rejects.toThrow(ForbiddenError);
      await expect(saveFeeSettings(office, { weeks: "0", dueDays: "14" }, t.db)).rejects.toThrow(InputError);
      await saveFeeSettings(office, { weeks: "6", dueDays: "14" }, t.db);
    });
  });

  describe("invoices", () => {
    it("only the Accountant and the Director issue invoices", async () => {
      for (const actor of [admin, office, management]) {
        await expect(issueInvoices(actor, termId, DAY_2, t.db)).rejects.toThrow(ForbiddenError);
      }
    });

    it("issues one snapshot invoice per pupil from the active items, and emails the parent", async () => {
      const before = devOutbox().length;
      const result = await issueInvoices(accountant, termId, DAY_2, t.db);
      expect(result).toEqual({ issued: 4, alreadyHad: 0, nothingToBill: 0 });
      const rows = await withSchool(school, (tx) => tx.select().from(invoices), t.db);
      for (const row of rows) {
        const name = Object.keys(kid).find((k) => kid[k] === row.pupilId)!;
        invoiceOf[name] = row.id;
      }
      const page = (await getInvoicePage(accountant, invoiceOf.amina, DAY_2, t.db))!;
      expect(page.invoice.lines.map((l) => [l.name, l.amount])).toEqual([
        ["School fees · Primary", 185000],
        ["Books", 22000],
      ]); // the draft Uniform item is not billed
      expect(page.invoice.total).toBe(207000);
      expect(page.invoice.dueOn).toBe("2026-09-29");
      expect(page.invoice.number).toMatch(/^INV-10\d\d$/);
      // Only Amina's parent has an email address.
      const sent = devOutbox().slice(0, devOutbox().length - before);
      expect(sent.map((m) => m.to)).toEqual(["amina.parent@example.com"]);
      expect(sent[0].text).toContain("₦207,000");
    });

    it("issuing again skips pupils who already have one; editing an item never changes an invoice", async () => {
      expect(await issueInvoices(director, termId, DAY_2, t.db)).toEqual({ issued: 0, alreadyHad: 4, nothingToBill: 0 });
      await saveFeeItem(office, schoolFeesId, { ...ITEM, amount: "200000" }, t.db);
      const page = (await getInvoicePage(accountant, invoiceOf.amina, DAY_2, t.db))!;
      expect(page.invoice.lines[0].amount).toBe(185000);
      await saveFeeItem(office, schoolFeesId, ITEM, t.db);
    });

    it("totals appear only for the Accountant and the Director", async () => {
      const forAccountant = await getFeesOverview(accountant, termId, DAY_2, t.db);
      expect(forAccountant.termTotals).toEqual({ billed: 828000, collected: 0, outstanding: 828000, invoices: 4, owing: 4 });
      expect(forAccountant.sessionTotals?.billed).toBe(828000);
      expect((await getFeesOverview(director, termId, DAY_2, t.db)).termTotals).not.toBeNull();
      const forOffice = await getFeesOverview(office, termId, DAY_2, t.db);
      expect(forOffice.termTotals).toBeNull();
      expect(forOffice.sessionTotals).toBeNull();
      expect(forOffice.invoices).toHaveLength(4);
      for (const actor of [admin, management, parent]) {
        await expect(getFeesOverview(actor, termId, DAY_2, t.db)).rejects.toThrow(ForbiddenError);
        await expect(getInvoicePage(actor, invoiceOf.amina, DAY_2, t.db)).rejects.toThrow(ForbiddenError);
      }
    });
  });

  describe("the fee block (plan acceptance)", () => {
    it("an unpaid pupil is not blocked on day 42 and is blocked on day 43", async () => {
      const day42 = await withSchool(school, (tx) => blockedPupils(tx, null, DAY_42), t.db);
      expect(day42.size).toBe(0);
      const day43 = await withSchool(school, (tx) => blockedPupils(tx, null, DAY_43), t.db);
      expect(day43.get(kid.amina)).toBe(185000); // school fees only, not books
      expect(await withSchool(school, (tx) => resultsHiddenFromParents(tx, kid.amina, DAY_43), t.db)).toBe(true);
    });

    it("…and is unblocked by confirmation", async () => {
      const paymentId = await recordPayment(office, { invoiceId: invoiceOf.amina, reference: "GTB-882134417", amount: "185000", transferDate: "2026-10-25" }, DAY_43, t.db);
      // A claim alone changes nothing.
      expect(await withSchool(school, (tx) => resultsHiddenFromParents(tx, kid.amina, DAY_43), t.db)).toBe(true);
      const receipt = await confirmPayment(accountant, { paymentId, amount: "" }, DAY_43, t.db);
      expect(receipt).toMatch(/^RCT-10\d\d-01$/);
      expect(await withSchool(school, (tx) => resultsHiddenFromParents(tx, kid.amina, DAY_43), t.db)).toBe(false);
    });

    it("an instalment pupil on schedule is never blocked", async () => {
      await setInstalmentPlan(
        accountant,
        { invoiceId: invoiceOf.bayo, dates: ["2026-10-01", "2026-11-30", ""], amounts: ["100000", "107000", ""] },
        DAY_2,
        t.db,
      );
      const paymentId = await recordPayment(office, { invoiceId: invoiceOf.bayo, reference: "ZEN-0001", amount: "100000", transferDate: "2026-09-30" }, at("2026-10-02"), t.db);
      await confirmPayment(director, { paymentId, amount: "100000" }, at("2026-10-02"), t.db);
      for (const day of ["2026-10-26", "2026-11-15", "2026-11-30"]) {
        expect(await withSchool(school, (tx) => resultsHiddenFromParents(tx, kid.bayo, at(day)), t.db)).toBe(false);
      }
      // The second instalment's date passes unpaid: the exemption ends.
      expect(await withSchool(school, (tx) => resultsHiddenFromParents(tx, kid.bayo, at("2026-12-01")), t.db)).toBe(true);
    });

    it("an instalment plan must add up to the total and has at least two instalments", async () => {
      await expect(setInstalmentPlan(accountant, { invoiceId: invoiceOf.dayo, dates: ["2026-10-01", "2026-11-01"], amounts: ["1000", "1000"] }, DAY_2, t.db)).rejects.toThrow("add up");
      await expect(setInstalmentPlan(accountant, { invoiceId: invoiceOf.dayo, dates: ["2026-10-01"], amounts: ["207000"] }, DAY_2, t.db)).rejects.toThrow("two");
      await expect(setInstalmentPlan(office, { invoiceId: invoiceOf.dayo, dates: ["2026-10-01", "2026-11-01"], amounts: ["107000", "100000"] }, DAY_2, t.db)).rejects.toThrow(ForbiddenError);
    });

    it("Administration, the Accountant and the Director can lift a block, with a reason and an optional last day", async () => {
      await expect(overrideFeeBlock(admin, { pupilId: kid.chiamaka, reason: "x", expiresOn: "" }, DAY_43, t.db)).rejects.toThrow(ForbiddenError);
      await expect(overrideFeeBlock(management, { pupilId: kid.chiamaka, reason: "x", expiresOn: "" }, DAY_43, t.db)).rejects.toThrow(ForbiddenError);
      await expect(overrideFeeBlock(office, { pupilId: kid.chiamaka, reason: " ", expiresOn: "" }, DAY_43, t.db)).rejects.toThrow(InputError);
      await overrideFeeBlock(office, { pupilId: kid.chiamaka, reason: "Father paying on Friday", expiresOn: "2026-10-30" }, DAY_43, t.db);
      expect(await withSchool(school, (tx) => resultsHiddenFromParents(tx, kid.chiamaka, DAY_43), t.db)).toBe(false);
      expect(await withSchool(school, (tx) => resultsHiddenFromParents(tx, kid.chiamaka, at("2026-10-31")), t.db)).toBe(true);
      const [audit] = await withSchool(school, (tx) => tx.select().from(auditLog).where(eq(auditLog.action, "fee_block.overridden")), t.db);
      expect(audit.recordId).toBe(kid.chiamaka);
    });

    it("a scholarship on school fees lowers what blocks", async () => {
      await expect(addAdjustment(office, { invoiceId: invoiceOf.dayo, lineId: "", type: "scholarship", amount: "1", reason: "x" }, DAY_43, t.db)).rejects.toThrow(ForbiddenError);
      const page = (await getInvoicePage(accountant, invoiceOf.dayo, DAY_43, t.db))!;
      const fees = page.feeLines.find((l) => l.blocksAccess)!;
      await expect(addAdjustment(accountant, { invoiceId: invoiceOf.dayo, lineId: fees.id, type: "scholarship", amount: "85000", reason: "" }, DAY_43, t.db)).rejects.toThrow(InputError);
      await expect(addAdjustment(accountant, { invoiceId: invoiceOf.dayo, lineId: fees.id, type: "waiver", amount: "999999", reason: "Too much" }, DAY_43, t.db)).rejects.toThrow(InputError);
      await addAdjustment(accountant, { invoiceId: invoiceOf.dayo, lineId: fees.id, type: "scholarship", amount: "85000", reason: "Sports scholarship" }, DAY_43, t.db);
      const blocked = await withSchool(school, (tx) => blockedPupils(tx, [kid.dayo], DAY_43), t.db);
      expect(blocked.get(kid.dayo)).toBe(100000);
      const after = (await getInvoicePage(accountant, invoiceOf.dayo, DAY_43, t.db))!;
      expect(after.invoice.total).toBe(122000);
    });
  });

  describe("payments", () => {
    it("only Administration, the Accountant and the Director record; only the Accountant and the Director confirm", async () => {
      for (const actor of [admin, management, parent]) {
        await expect(recordPayment(actor, { invoiceId: invoiceOf.dayo, reference: "X-1", amount: "1000", transferDate: "2026-10-20" }, DAY_43, t.db)).rejects.toThrow(ForbiddenError);
      }
      const paymentId = await recordPayment(office, { invoiceId: invoiceOf.dayo, reference: "UBA-55", amount: "50000", transferDate: "2026-10-20" }, DAY_43, t.db);
      for (const actor of [admin, office, management]) {
        await expect(confirmPayment(actor, { paymentId, amount: "" }, DAY_43, t.db)).rejects.toThrow(ForbiddenError);
        await expect(rejectPayment(actor, { paymentId, reason: "x" }, DAY_43, t.db)).rejects.toThrow(ForbiddenError);
      }
      // The confirmed amount may differ from the claim: what reached the bank counts.
      await confirmPayment(director, { paymentId, amount: "45000" }, DAY_43, t.db);
      const page = (await getInvoicePage(accountant, invoiceOf.dayo, DAY_43, t.db))!;
      expect(page.invoice.paid).toBe(45000);
    });

    it("nobody confirms a payment they recorded themselves", async () => {
      const paymentId = await recordPayment(accountant, { invoiceId: invoiceOf.dayo, reference: "UBA-56", amount: "1000", transferDate: "2026-10-20" }, DAY_43, t.db);
      await expect(confirmPayment(accountant, { paymentId, amount: "" }, DAY_43, t.db)).rejects.toThrow("someone else");
      await confirmPayment(accountant2, { paymentId, amount: "" }, DAY_43, t.db);
    });

    it("a bank reference is used once, the amount and date are checked", async () => {
      await expect(recordPayment(office, { invoiceId: invoiceOf.chiamaka, reference: "gtb-882134417", amount: "1000", transferDate: "2026-10-20" }, DAY_43, t.db)).rejects.toThrow("already used");
      await expect(recordPayment(office, { invoiceId: invoiceOf.chiamaka, reference: "", amount: "1000", transferDate: "2026-10-20" }, DAY_43, t.db)).rejects.toThrow(InputError);
      await expect(recordPayment(office, { invoiceId: invoiceOf.chiamaka, reference: "N-1", amount: "999999", transferDate: "2026-10-20" }, DAY_43, t.db)).rejects.toThrow(InputError);
      await expect(recordPayment(office, { invoiceId: invoiceOf.chiamaka, reference: "N-1", amount: "1000", transferDate: "2026-12-25" }, DAY_43, t.db)).rejects.toThrow("future");
    });

    it("a rejected claim needs a reason and frees its reference; a reversal puts the balance back", async () => {
      const claim = await recordPayment(office, { invoiceId: invoiceOf.chiamaka, reference: "ACC-9", amount: "185000", transferDate: "2026-10-20" }, DAY_43, t.db);
      await expect(rejectPayment(accountant, { paymentId: claim, reason: "" }, DAY_43, t.db)).rejects.toThrow(InputError);
      await rejectPayment(accountant, { paymentId: claim, reason: "Not in the bank statement" }, DAY_43, t.db);
      await expect(confirmPayment(director, { paymentId: claim, amount: "" }, DAY_43, t.db)).rejects.toThrow("already been decided");

      const again = await recordPayment(office, { invoiceId: invoiceOf.chiamaka, reference: "ACC-9", amount: "185000", transferDate: "2026-10-21" }, at("2026-11-02"), t.db);
      await confirmPayment(director, { paymentId: again, amount: "" }, at("2026-11-02"), t.db);
      expect(await withSchool(school, (tx) => resultsHiddenFromParents(tx, kid.chiamaka, at("2026-11-02")), t.db)).toBe(false);
      await reversePayment(accountant, { paymentId: again, reason: "Transfer returned by the bank" }, at("2026-11-02"), t.db);
      expect(await withSchool(school, (tx) => resultsHiddenFromParents(tx, kid.chiamaka, at("2026-11-02")), t.db)).toBe(true);
      const actions = (await withSchool(school, (tx) => tx.select({ action: auditLog.action }).from(auditLog).where(eq(auditLog.recordId, again)), t.db)).map((r) => r.action);
      expect(actions.sort()).toEqual(["payment.confirmed", "payment.recorded", "payment.reversed"]);
    });

    it("the receipt shows what this payment paid on each line, school fees first", async () => {
      const [row] = await withSchool(school, (tx) => tx.select().from(payments).where(eq(payments.invoiceId, invoiceOf.amina)), t.db);
      const receipt = await getReceipt(office, row.id, DAY_43, t.db);
      expect(receipt.lines.map((l) => [l.name, l.billed, l.paidNow])).toEqual([
        ["School fees · Primary", 185000, 185000],
        ["Books", 22000, 0],
      ]);
      expect(receipt.balanceAfter).toBe(22000);
      expect(receipt.receivedFrom).toBe("Parent of Amina");
      await expect(getReceipt(admin, row.id, DAY_43, t.db)).rejects.toThrow(ForbiddenError);
    });

    it("the receipt email goes out when its switch is on, and not when it is off", async () => {
      const before = devOutbox().length;
      const one = await recordPayment(office, { invoiceId: invoiceOf.amina, reference: "R-1", amount: "11000", transferDate: "2026-10-20" }, DAY_43, t.db);
      await confirmPayment(accountant, { paymentId: one, amount: "" }, DAY_43, t.db);
      expect(devOutbox().length).toBe(before + 1);
      expect(devOutbox()[0].subject).toContain("receipt RCT-");
      await setNotificationSwitch(admin, { type: "payment_confirmed", enabled: false }, t.db);
      const two = await recordPayment(office, { invoiceId: invoiceOf.amina, reference: "R-2", amount: "11000", transferDate: "2026-10-20" }, DAY_43, t.db);
      await confirmPayment(accountant, { paymentId: two, amount: "" }, DAY_43, t.db);
      expect(devOutbox().length).toBe(before + 1);
    });
  });

  describe("home dashboard fee totals (added up in the database)", () => {
    it("match the fees overview, with a scholarship and confirmed, rejected and reversed payments", async () => {
      const overview = await getFeesOverview(accountant, undefined, DAY_43, t.db);
      const home = await getFeesHomeSummary(accountant, DAY_43, t.db);
      expect(home.term.id).toBe(overview.term.id);
      expect(overview.termTotals!.collected).toBeGreaterThan(0);
      expect(home.termTotals).toEqual(overview.termTotals);
      // Per level, billed and collected add up to the same totals.
      const levels = home.byLevel!;
      expect(levels.reduce((sum, l) => sum + l.billed, 0)).toBe(overview.termTotals!.billed);
      expect(levels.reduce((sum, l) => sum + l.collected, 0)).toBe(overview.termTotals!.collected);
      expect(home.toConfirm.map((c) => c.id).sort()).toEqual(overview.toConfirm.map((c) => c.id).sort());
    });

    it("the office sees the claims but no revenue", async () => {
      const home = await getFeesHomeSummary(office, DAY_43, t.db);
      expect(home.termTotals).toBeNull();
      expect(home.byLevel).toBeNull();
    });
  });

  describe("tenant isolation", () => {
    const TABLES = [feeItems, invoices, invoiceLines, payments, instalmentPlans, feeBlockOverrides] as const;

    it("another school sees none of this school's fee rows", async () => {
      for (const table of TABLES) {
        expect(await withSchool(otherSchool, (tx) => tx.select().from(table), t.db)).toEqual([]);
        expect((await withSchool(school, (tx) => tx.select().from(table), t.db)).length).toBeGreaterThan(0);
      }
      expect((await getFeesOverview(otherAccountant, undefined, DAY_2, t.db).catch(() => ({ invoices: [] }))).invoices).toEqual([]);
      expect(await getInvoicePage(otherAccountant, invoiceOf.amina, DAY_2, t.db)).toBeNull();
      expect(await listFeeItems(otherAccountant, t.db)).toEqual([]);
    });

    it("another school cannot write fee rows for this school", async () => {
      await expect(withSchool(otherSchool, (tx) => tx.insert(feeItems).values({ schoolId: school, name: "Sneaky", amount: 1 }), t.db)).rejects.toThrow();
      await expect(
        withSchool(otherSchool, (tx) => tx.insert(feeBlockOverrides).values({ schoolId: school, pupilId: kid.amina, reason: "x" }), t.db),
      ).rejects.toThrow();
      await expect(confirmPayment(otherAccountant, { paymentId: (await anyPayment()).id, amount: "" }, DAY_43, t.db)).rejects.toThrow(InputError);
    });

    async function anyPayment() {
      const [row] = await withSchool(school, (tx) => tx.select().from(payments).where(and(eq(payments.status, "confirmed"))), t.db);
      return row;
    }
  });
});
