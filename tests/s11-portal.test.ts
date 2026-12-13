// S11 parent portal. Plan acceptance: "a parent with two children switches between them; a
// blocked parent cannot open the result link; link expires and can be re-issued". Also: parent
// accounts made from the guardian record, the four-digit check and lock, sharing on WhatsApp,
// the bank reference a parent enters, own phone and email, permissions on the server, and tenant
// isolation for the two new tables.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { and, eq } from "drizzle-orm";
import { auditLog, classArms, guardians, messages, payments, resultLinkEvents, resultLinks, schoolProfiles, terms, userGroups, users, groups } from "@/db/schema";
import { withSchool } from "@/db/tenant";
import { addGuardianAccounts } from "@/features/users/service";
import { issueInvoices } from "@/features/fees/invoices";
import { saveFeeItem, type FeeItemInput } from "@/features/fees/items";
import { confirmPayment } from "@/features/fees/payments";
import { ForbiddenError, type Actor } from "@/features/permissions/actor";
import { claimPayment, getMyReceipt, getParentProfile, updateMyContact } from "@/features/portal/account";
import { NotYourChildError } from "@/features/portal/children";
import { getChildAttendance, getChildFees, getChildResults, getParentHome } from "@/features/portal/pages";
import { createPupil } from "@/features/pupils/pupils";
import { approveClass } from "@/features/results/approval";
import { saveSheet } from "@/features/results/sheets";
import { createResultLinks, getResultLink, listResultLinks, reissueResultLink, revokeResultLink, shareResultLink, unlockResultLink } from "@/features/result-links/links";
import { digitsMatch, lastFour, linkState, newLinkToken, shareMessage, whatsAppLink } from "@/features/result-links/rules";
import { checkLinkDigits, viewResultLink } from "@/features/result-links/viewer";
import { addSubject, createClass } from "@/features/setup/classes";
import { createSession, openTerm } from "@/features/setup/terms";
import { setClassTeacherArms } from "@/features/staff/assignments";
import { createStaff } from "@/features/staff/service";
import { InputError } from "@/lib/input-error";
import { actorFor, createSchool, createUser } from "./helpers/fixtures";
import { createTestDatabase, type TestDatabase } from "./helpers/test-database";

const at = (day: string) => new Date(`${day}T10:00:00Z`); // 11:00 in Lagos
const DAY_2 = at("2026-09-15");
const DAY_43 = at("2026-10-26"); // the fee block starts (6 weeks after 14 September)

const tokenOf = (url: string) => url.split("/r/")[1];

describe("result link rules (no database)", () => {
  it("tokens are long, random and URL-safe", () => {
    const a = newLinkToken();
    expect(a.length).toBeGreaterThanOrEqual(32);
    expect(a).toMatch(/^[A-Za-z0-9_-]+$/);
    expect(newLinkToken()).not.toBe(a);
  });

  it("the second check is the last four digits of a guardian's phone", () => {
    expect(lastFour("0803 555 0142")).toBe("0142");
    expect(digitsMatch("0142", ["08035550142"])).toBe(true);
    expect(digitsMatch("142", ["08035550142"])).toBe(false);
    expect(digitsMatch("9999", ["08035550142", "08099999999"])).toBe(true);
  });

  it("revoked beats locked beats expired", () => {
    const base = { revokedAt: null, lockedAt: null, expiresOn: "2026-10-01" };
    expect(linkState(base, "2026-10-01")).toBe("active");
    expect(linkState(base, "2026-10-02")).toBe("expired");
    expect(linkState({ ...base, lockedAt: new Date() }, "2026-10-02")).toBe("locked");
    expect(linkState({ ...base, lockedAt: new Date(), revokedAt: new Date() }, "2026-09-01")).toBe("revoked");
  });

  it("WhatsApp click to chat uses the number on record and the message", () => {
    const text = shareMessage({ guardianName: "Mrs Adaeze Okafor", pupilFirstName: "Amina", termLabel: "first term", schoolName: "Wakefield", url: "https://x.test/r/abc", expiresOn: "Sat 31 Oct" });
    expect(text).toContain("Dear Mrs Adaeze Okafor,");
    expect(text).toContain("https://x.test/r/abc");
    expect(whatsAppLink("08035550142", text)).toMatch(/^https:\/\/wa\.me\/2348035550142\?text=/);
  });
});

describe("parent portal", () => {
  let t: TestDatabase;
  let school: string;
  let otherSchool: string;
  let admin: Actor;
  let director: Actor;
  let office: Actor; // Administration
  let accountant: Actor;
  let teacher: Actor;
  let otherAdmin: Actor;
  let okafor: Actor; // mother of Amina and Tobi
  let eze: Actor; // father of Daniel
  let armA: string;
  let termId: string;
  const kid: Record<string, string> = {};
  const invoiceOf: Record<string, string> = {};
  const linkOf: Record<string, string> = {};

  const linkUrl = async (linkId: string) => (await getResultLink(office, linkId, DAY_2, t.db)).url!;

  beforeAll(async () => {
    t = await createTestDatabase();
    school = (await createSchool(t.db, "s11-portal")).id;
    otherSchool = (await createSchool(t.db, "s11-other")).id;
    const make = async (email: string, groupKeys: string[], id = school) => actorFor(t.db, await createUser(t.db, id, { email, groups: groupKeys }));
    admin = await make("admin@t.ng", ["administrator"]);
    director = await make("head@t.ng", ["director"]);
    office = await make("office@t.ng", ["administration"]);
    accountant = await make("accounts@t.ng", ["accountant"]);
    teacher = await make("teach@t.ng", ["class_teacher"]);
    otherAdmin = await make("other@t.ng", ["administrator"], otherSchool);

    await createSession(
      admin,
      { name: "2026/27", terms: [{ opensOn: "2026-09-14", closesOn: "2026-12-11" }, { opensOn: "2027-01-04", closesOn: "2027-03-26" }, { opensOn: "2027-04-26", closesOn: "2027-07-16" }] },
      t.db,
    );
    const [first] = await withSchool(school, (tx) => tx.select().from(terms).where(eq(terms.number, 1)), t.db);
    termId = first.id;
    await openTerm(admin, termId, t.db);
    await withSchool(school, (tx) => tx.update(schoolProfiles).set({ email: "office@wakefield.test", bankName: "GTBank", bankAccountName: "Wakefield School", bankAccountNumber: "0123456789" }), t.db);

    const maths = (await addSubject(admin, { name: "Mathematics", level: "primary" }, t.db)).id;
    const english = (await addSubject(admin, { name: "English", level: "primary" }, t.db)).id;
    const p4 = (await createClass(admin, { name: "Primary 4", level: "primary", arms: ["A"] }, t.db)).id;
    armA = (await withSchool(school, (tx) => tx.select().from(classArms).where(eq(classArms.classId, p4)), t.db))[0].id;

    const mother = { fullName: "Mrs Adaeze Okafor", relationship: "Mother", phone: "08035550142", email: "okafor@example.com" };
    const add = async (firstName: string, lastName: string, guardian: typeof mother) =>
      (await createPupil(admin, { firstName, lastName, dateOfBirth: "2017-03-14", gender: "female", classArmId: armA, admissionDate: "", homeAddress: "", guardian }, t.db)).id;
    kid.amina = await add("Amina", "Okafor", mother);
    kid.tobi = await add("Tobi", "Okafor", mother);
    kid.daniel = await add("Daniel", "Eze", { fullName: "Mr Eze", relationship: "Father", phone: "08035550999", email: "eze@example.com" });

    const tunde = await createStaff(admin, { fullName: "Tunde Balogun", category: "teaching", position: "", phone: "08000000000", email: "tunde@private.test", status: "active", userId: teacher.userId }, t.db);
    await setClassTeacherArms(admin, tunde.id, [armA], t.db);

    // Results entered by the Administrator ("edit any") and approved by the Director.
    const rows = [kid.amina, kid.tobi, kid.daniel].map((pupilId) => ({ pupilId, marks: { ca1: "15", ca2: "15", exam: "50" }, rubricLevel: "", comment: "" }));
    await saveSheet(admin, { armId: armA, subjectId: maths, rows, submit: true }, t.db);
    await saveSheet(admin, { armId: armA, subjectId: english, rows, submit: true }, t.db);
    await approveClass(director, armA, t.db);

    // School fees count toward the block; invoices on day 2 of term.
    const item: FeeItemInput = {
      name: "School fees",
      category: "Tuition",
      amount: "185000",
      blocksAccess: true,
      appliesTo: "levels",
      levels: ["primary"],
      classIds: [],
      pupilIds: "",
      schedule: "term",
      allowInstalments: false,
      status: "active",
    };
    await saveFeeItem(office, null, item, t.db);
    await issueInvoices(accountant, termId, DAY_2, t.db);
    const fees = await getChildFees(director, undefined, DAY_2, t.db).catch(() => null);
    expect(fees).toBeNull(); // the Director is not a parent
  }, 900_000);

  afterAll(async () => {
    await t?.drop();
  });

  describe("parent accounts", () => {
    // Passwords change: the Administrator makes parent accounts from guardians' emails (once
    // each, however often it runs); nobody can make one by asking at the sign-in page.
    it("are made by the Administrator for guardians with an email, once each, in the Parent group", async () => {
      await expect(addGuardianAccounts(teacher, t.db)).rejects.toThrow();
      await addGuardianAccounts(admin, t.db);
      await addGuardianAccounts(admin, t.db);
      const found = await t.db.select().from(users).where(eq(users.email, "okafor@example.com"));
      expect(found).toHaveLength(1);
      expect(found[0].fullName).toBe("Mrs Adaeze Okafor");
      expect(await t.db.select().from(users).where(eq(users.email, "nobody@example.com"))).toHaveLength(0);
      okafor = await actorFor(t.db, found[0]);
      expect(okafor.groups.map((g) => g.key)).toEqual(["parent"]);
      expect(okafor.permissions.has("portal.view")).toBe(true);
      expect(found[0].status).toBe("invited");
      const created = await withSchool(school, (tx) => tx.select().from(auditLog).where(and(eq(auditLog.action, "parent.account_created"), eq(auditLog.recordLabel, "okafor@example.com"))), t.db);
      expect(created).toHaveLength(1);

      const [ezeUser] = await t.db.select().from(users).where(eq(users.email, "eze@example.com"));
      eze = await actorFor(t.db, ezeUser);
    });

    it("a staff member who is also a guardian keeps their account and joins Parent", async () => {
      await withSchool(school, (tx) => tx.update(guardians).set({ email: "teach@t.ng" }).where(eq(guardians.fullName, "Mr Eze")), t.db);
      await addGuardianAccounts(admin, t.db);
      const [parentGroup] = await withSchool(school, (tx) => tx.select().from(groups).where(eq(groups.key, "parent")), t.db);
      const member = await withSchool(school, (tx) => tx.select().from(userGroups).where(and(eq(userGroups.userId, teacher.userId), eq(userGroups.groupId, parentGroup.id))), t.db);
      expect(member).toHaveLength(1);
      await withSchool(school, (tx) => tx.update(guardians).set({ email: "eze@example.com" }).where(eq(guardians.fullName, "Mr Eze")), t.db);
    });
  });

  describe("children", () => {
    it("a parent with two children switches between them", async () => {
      const home = await getParentHome(okafor, undefined, DAY_2, t.db);
      expect(home.children.map((c) => c.firstName)).toEqual(["Amina", "Tobi"]);
      expect(home.child?.id).toBe(kid.amina);
      expect(home.summaries.get(kid.amina)?.balance).toBe(185000);
      expect(home.summaries.get(kid.amina)?.latestReport?.id).toBe(termId);

      const tobi = await getParentHome(okafor, kid.tobi, DAY_2, t.db);
      expect(tobi.child?.firstName).toBe("Tobi");
      const results = await getChildResults(okafor, kid.tobi, undefined, DAY_2, t.db);
      expect(results.card?.cards[0].pupil.name).toBe("Tobi Okafor");
      expect(results.card?.cards[0].pupil.photoUrl ?? "").not.toContain("/pupils/");
    });

    it("another family's child is not found, on every page", async () => {
      expect((await getParentHome(okafor, kid.daniel, DAY_2, t.db)).child).toBeNull();
      expect((await getChildResults(okafor, kid.daniel, undefined, DAY_2, t.db)).card).toBeNull();
      expect((await getChildFees(okafor, kid.daniel, DAY_2, t.db)).invoices).toEqual([]);
      expect((await getChildAttendance(okafor, kid.daniel, DAY_2, t.db)).child).toBeNull();
      expect((await getParentHome(eze, undefined, DAY_2, t.db)).children.map((c) => c.firstName)).toEqual(["Daniel"]);
    });

    it("staff without the portal permission are refused", async () => {
      await expect(getParentHome(office, undefined, DAY_2, t.db)).rejects.toThrow(ForbiddenError);
      await expect(getChildResults(admin, kid.amina, undefined, DAY_2, t.db)).rejects.toThrow(ForbiddenError);
    });

    it("the child's teachers are shown by name only", async () => {
      const profile = await getParentProfile(okafor, t.db);
      expect(profile.children[0].classTeacher).toBe("Tunde Balogun");
      expect(JSON.stringify(profile)).not.toContain("tunde@private.test");
      expect(profile.phone).toBe("0803 555 0142");
    });
  });

  describe("fee block", () => {
    it("results are hidden from day 43 while school fees are unpaid, with the bank details", async () => {
      const before = await getChildResults(okafor, kid.amina, undefined, DAY_2, t.db);
      expect(before.blocked).toBeNull();
      const after = await getChildResults(okafor, kid.amina, undefined, DAY_43, t.db);
      expect(after.card).toBeNull();
      expect(after.blocked?.amount).toBe(185000);
      expect(after.blocked?.bank.accountNumber).toBe("0123456789");
    });
  });

  describe("result links", () => {
    it("staff create one per pupil; pressing again adds none", async () => {
      expect(await createResultLinks(office, { armId: armA, termId, expiresOn: "2026-11-30" }, DAY_2, t.db)).toEqual({ created: 3, alreadyHad: 0 });
      expect(await createResultLinks(admin, { armId: armA, termId, expiresOn: "2026-11-30" }, DAY_2, t.db)).toEqual({ created: 0, alreadyHad: 3 });
      await expect(createResultLinks(office, { armId: armA, termId, expiresOn: "2026-09-01" }, DAY_2, t.db)).rejects.toThrow(InputError);
      const list = await listResultLinks(director, termId, DAY_2, t.db);
      expect(list.counts.active).toBe(3);
      for (const row of list.rows) linkOf[row.pupilName.split(" ")[0].toLowerCase()] = row.id;
    });

    it("only Administrator and Administration create; the Director sees and revokes; others are refused", async () => {
      for (const actor of [director, accountant, teacher, okafor]) {
        await expect(createResultLinks(actor, { armId: armA, termId, expiresOn: "2026-11-30" }, DAY_2, t.db)).rejects.toThrow(ForbiddenError);
      }
      await expect(listResultLinks(teacher, termId, DAY_2, t.db)).rejects.toThrow(ForbiddenError);
      await expect(listResultLinks(okafor, termId, DAY_2, t.db)).rejects.toThrow(ForbiddenError);
      const seen = await getResultLink(director, linkOf.amina, DAY_2, t.db);
      expect(seen.url).toBeNull(); // only those who send links see them
      await expect(unlockResultLink(director, linkOf.amina, t.db)).rejects.toThrow(ForbiddenError);
      await expect(shareResultLink(director, linkOf.amina, "x", DAY_2, t.db)).rejects.toThrow(ForbiddenError);
    });

    it("tokens are stored hashed and encrypted, never in plain text", async () => {
      const url = await linkUrl(linkOf.amina);
      const [row] = await withSchool(school, (tx) => tx.select().from(resultLinks).where(eq(resultLinks.id, linkOf.amina)), t.db);
      expect(row.tokenHash).not.toContain(tokenOf(url));
      expect(row.tokenEncrypted).not.toContain(tokenOf(url));
    });

    it("asks for the last four digits, then shows the card; every open is logged", async () => {
      const token = tokenOf(await linkUrl(linkOf.amina));
      expect((await viewResultLink(token, undefined, DAY_2, t.db)).kind).toBe("ask");
      const wrong = await checkLinkDigits(token, "1111", DAY_2, t.db);
      expect(wrong).toEqual({ ok: false, error: "Those digits are wrong. 4 attempts left." });
      const right = await checkLinkDigits(token, "0142", DAY_2, t.db);
      expect(right.ok).toBe(true);
      const view = await viewResultLink(token, right.ok ? right.pass : undefined, DAY_2, t.db);
      expect(view.kind).toBe("card");
      if (view.kind === "card") expect(view.data.cards[0].pupil.name).toBe("Amina Okafor");
      // A pass for one link does not open another.
      const tobiToken = tokenOf(await linkUrl(linkOf.tobi));
      expect((await viewResultLink(tobiToken, right.ok ? right.pass : undefined, DAY_2, t.db)).kind).toBe("ask");
      const detail = await getResultLink(office, linkOf.amina, DAY_2, t.db);
      expect(detail.openCount).toBe(1);
      expect(detail.events.map((e) => e.event)).toEqual(["created", "wrong_digits", "opened"]);
      expect((await viewResultLink("not-a-real-token-but-long-enough-000000", undefined, DAY_2, t.db)).kind).toBe("unknown");
    });

    it("a blocked parent cannot open the result link: they see the balance and how to pay", async () => {
      const token = tokenOf(await linkUrl(linkOf.amina));
      const right = await checkLinkDigits(token, "0142", DAY_43, t.db);
      expect(right.ok).toBe(true);
      const view = await viewResultLink(token, right.ok ? right.pass : undefined, DAY_43, t.db);
      expect(view.kind).toBe("blocked");
      if (view.kind === "blocked") expect(view.amount).toBe(185000);
      const events = (await getResultLink(office, linkOf.amina, DAY_43, t.db)).events.map((e) => e.event);
      expect(events).toContain("fee_blocked");
    });

    it("locks after 5 wrong attempts; staff unlock it", async () => {
      const token = tokenOf(await linkUrl(linkOf.tobi));
      for (let i = 0; i < 4; i++) await checkLinkDigits(token, "9999", DAY_2, t.db);
      const fifth = await checkLinkDigits(token, "9999", DAY_2, t.db);
      expect(fifth.ok).toBe(false);
      expect((await viewResultLink(token, undefined, DAY_2, t.db)).kind).toBe("locked");
      expect((await checkLinkDigits(token, "0142", DAY_2, t.db)).ok).toBe(false);
      await unlockResultLink(office, linkOf.tobi, t.db);
      expect((await viewResultLink(token, undefined, DAY_2, t.db)).kind).toBe("ask");
      expect((await checkLinkDigits(token, "0142", DAY_2, t.db)).ok).toBe(true);
    });

    it("a link expires and can be re-issued; the old one stops working", async () => {
      const oldToken = tokenOf(await linkUrl(linkOf.daniel));
      expect((await viewResultLink(oldToken, undefined, at("2026-12-01"), t.db)).kind).toBe("expired");
      const newId = await reissueResultLink(office, linkOf.daniel, "2026-12-31", at("2026-12-01"), t.db);
      expect(newId).not.toBe(linkOf.daniel);
      expect((await viewResultLink(oldToken, undefined, at("2026-12-01"), t.db)).kind).toBe("revoked");
      const newToken = tokenOf(await linkUrl(newId));
      expect(newToken).not.toBe(oldToken);
      expect((await viewResultLink(newToken, undefined, at("2026-12-01"), t.db)).kind).toBe("ask");
      linkOf.daniel = newId;
    });

    it("staff send it on WhatsApp to a guardian on record only; each send is logged", async () => {
      const [mother] = await withSchool(school, (tx) => tx.select().from(guardians).where(eq(guardians.fullName, "Mrs Adaeze Okafor")), t.db);
      const [father] = await withSchool(school, (tx) => tx.select().from(guardians).where(eq(guardians.fullName, "Mr Eze")), t.db);
      const wa = await shareResultLink(office, linkOf.tobi, mother.id, DAY_2, t.db);
      expect(wa).toMatch(/^https:\/\/wa\.me\/2348035550142\?text=/);
      expect(decodeURIComponent(wa)).toContain("/r/");
      await expect(shareResultLink(office, linkOf.tobi, father.id, DAY_2, t.db)).rejects.toThrow(InputError);
      const events = await withSchool(school, (tx) => tx.select().from(resultLinkEvents).where(and(eq(resultLinkEvents.linkId, linkOf.tobi), eq(resultLinkEvents.event, "shared"))), t.db);
      expect(events).toHaveLength(1);
      expect(events[0].byName).toBe(office.fullName);
    });

    it("the Director can revoke", async () => {
      await revokeResultLink(director, linkOf.tobi, t.db);
      expect((await viewResultLink(tokenOf(await linkUrl(linkOf.tobi)), undefined, DAY_2, t.db)).kind).toBe("revoked");
      await expect(revokeResultLink(teacher, linkOf.amina, t.db)).rejects.toThrow(ForbiddenError);
    });
  });

  describe("bank reference and receipts", () => {
    it("a parent enters the bank reference for their own child only", async () => {
      const fees = await getChildFees(okafor, kid.amina, DAY_2, t.db);
      invoiceOf.amina = fees.invoices[0].id;
      invoiceOf.daniel = (await getChildFees(eze, kid.daniel, DAY_2, t.db)).invoices[0].id;
      await expect(claimPayment(okafor, { childId: kid.amina, invoiceId: invoiceOf.daniel, reference: "X", amount: "1000", transferDate: "2026-10-20" }, DAY_43, t.db)).rejects.toThrow(NotYourChildError);
      await expect(claimPayment(okafor, { childId: kid.daniel, invoiceId: invoiceOf.daniel, reference: "X", amount: "1000", transferDate: "2026-10-20" }, DAY_43, t.db)).rejects.toThrow(NotYourChildError);
      await expect(claimPayment(office, { childId: kid.amina, invoiceId: invoiceOf.amina, reference: "X", amount: "1000", transferDate: "2026-10-20" }, DAY_43, t.db)).rejects.toThrow(ForbiddenError);

      const paymentId = await claimPayment(okafor, { childId: kid.amina, invoiceId: invoiceOf.amina, reference: "GTB-1234", amount: "185000", transferDate: "2026-10-25" }, DAY_43, t.db);
      const [row] = await withSchool(school, (tx) => tx.select().from(payments).where(eq(payments.id, paymentId)), t.db);
      expect(row.status).toBe("claimed");
      expect(row.recordedBy).toBe(okafor.userId);
      // Same rule as the office: a reference is used once.
      await expect(claimPayment(okafor, { childId: kid.tobi, invoiceId: (await getChildFees(okafor, kid.tobi, DAY_2, t.db)).invoices[0].id, reference: "gtb-1234", amount: "1000", transferDate: "2026-10-25" }, DAY_43, t.db)).rejects.toThrow(InputError);

      // The Accountant confirms; the block lifts and the parent opens the receipt.
      await confirmPayment(accountant, { paymentId, amount: "" }, DAY_43, t.db);
      expect((await getChildResults(okafor, kid.amina, undefined, DAY_43, t.db)).card).not.toBeNull();
      const receipt = await getMyReceipt(okafor, paymentId, DAY_43, t.db);
      expect(receipt.payment.receiptNumber).toBeTruthy();
      await expect(getMyReceipt(eze, paymentId, DAY_43, t.db)).rejects.toThrow(NotYourChildError);

      // The result link now opens too.
      const token = tokenOf(await linkUrl(linkOf.amina));
      const pass = await checkLinkDigits(token, "0142", DAY_43, t.db);
      expect((await viewResultLink(token, pass.ok ? pass.pass : undefined, DAY_43, t.db)).kind).toBe("card");
    });
  });

  describe("own phone and email", () => {
    it("are validated, and a phone of another family is refused", async () => {
      await expect(updateMyContact(okafor, { phone: "12", email: "okafor@example.com" }, DAY_2, t.db)).rejects.toThrow(InputError);
      await expect(updateMyContact(okafor, { phone: "08035550142", email: "nope" }, DAY_2, t.db)).rejects.toThrow(InputError);
      await expect(updateMyContact(okafor, { phone: "08035550999", email: "okafor@example.com" }, DAY_2, t.db)).rejects.toThrow(InputError);
      await expect(updateMyContact(okafor, { phone: "08035550142", email: "eze@example.com" }, DAY_2, t.db)).rejects.toThrow(InputError);
    });

    it("a change is saved on the guardian and the account, audited, and the office and old email are told", async () => {
      expect(await updateMyContact(okafor, { phone: "0803 555 0143", email: "Adaeze@Example.com" }, DAY_2, t.db)).toEqual({ changed: true });
      const [mother] = await withSchool(school, (tx) => tx.select().from(guardians).where(eq(guardians.fullName, "Mrs Adaeze Okafor")), t.db);
      expect(mother.phone).toBe("08035550143");
      expect(mother.email).toBe("adaeze@example.com");
      const [account] = await t.db.select().from(users).where(eq(users.id, okafor.userId));
      expect(account.email).toBe("adaeze@example.com");
      const audit = await withSchool(school, (tx) => tx.select().from(auditLog).where(eq(auditLog.action, "guardian.contact_changed")), t.db);
      expect(audit).toHaveLength(1);
      expect(audit[0].oldValue).toEqual({ phone: "08035550142", email: "okafor@example.com" });
      const notes = await withSchool(school, (tx) => tx.select().from(messages).where(eq(messages.type, "contact_changed")), t.db);
      expect(notes.map((n) => n.recipient).sort()).toEqual(["office@wakefield.test", "okafor@example.com"]);

      // The same person, with the new email, still sees both children.
      okafor = await actorFor(t.db, account);
      expect((await getParentHome(okafor, undefined, DAY_2, t.db)).children).toHaveLength(2);
    });
  });

  describe("tenant isolation", () => {
    it("another school sees no result links or link events, and cannot open one", async () => {
      const rows = await withSchool(otherSchool, (tx) => tx.select().from(resultLinks), t.db);
      expect(rows).toHaveLength(0);
      expect(await withSchool(otherSchool, (tx) => tx.select().from(resultLinkEvents), t.db)).toHaveLength(0);
      await expect(getResultLink(otherAdmin, linkOf.amina, DAY_2, t.db)).rejects.toThrow(InputError);
      await expect(revokeResultLink(otherAdmin, linkOf.amina, t.db)).rejects.toThrow(InputError);
    });

    it("cannot write a link or event into another school", async () => {
      const [link] = await withSchool(school, (tx) => tx.select().from(resultLinks).where(eq(resultLinks.id, linkOf.amina)), t.db);
      await expect(
        withSchool(otherSchool, (tx) => tx.insert(resultLinks).values({ ...link, id: undefined, schoolId: school, tokenHash: "x" }), t.db),
      ).rejects.toThrow();
      await expect(
        withSchool(otherSchool, (tx) => tx.insert(resultLinkEvents).values({ schoolId: school, linkId: link.id, event: "opened", byName: "Visitor" }), t.db),
      ).rejects.toThrow();
    });
  });
});
