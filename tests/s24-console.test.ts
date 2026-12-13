// S24 Platform Console operations (plan S24, docs/PLATFORM-CONSOLE.md). Acceptance: a renewal
// reminder is sent 60 days before; a support grant expires on time and every view is logged; a
// failed backup raises an alert. Also: licence invoices and payments, roles (Support views only),
// releases, hosting reminders, and row-level security on the support tables.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { auditLog, families, platformAudit, platformBackupRuns, platformLicences, pupils, schools, supportGrants, supportViews } from "@/db/schema";
import { withSchool } from "@/db/tenant";
import { devOutbox } from "@/features/email/send";
import { makeOwner, type Owner } from "@/features/platform/accounts";
import { alertRecipients, saveAlertSettings } from "@/features/platform/alerts";
import { checkBackupsStale, recordBackupRun } from "@/features/platform/backups";
import { addBill, cardExpiryDay, saveCard, sendHostingReminders } from "@/features/platform/hosting";
import { invoiceNumber, licenceState, reminderDue } from "@/features/platform/licence-rules";
import { getLicence, listLicences, recordLicencePayment, sendLicenceInvoice, sendRenewalReminders } from "@/features/platform/licences";
import { addRelease, listReleases, markReleased, rollBack, setReleaseSteps, RELEASE_STEPS } from "@/features/platform/releases";
import { endSupport, requestSupport, supportLog, viewSupport } from "@/features/platform/support";
import { supportState } from "@/features/platform/support-rules";
import { declineSupport, endSupportGrant, grantSupport, listSupportRequests } from "@/features/support-access/service";
import { InputError } from "@/lib/input-error";
import { actorFor, createSchool, createUser } from "./helpers/fixtures";
import { createTestDatabase, type TestDatabase } from "./helpers/test-database";

const HOUR = 3_600_000;

describe("rules (no database)", () => {
  it("sends the renewal reminder once, from 60 days before", () => {
    expect(reminderDue("2027-04-30", null, "2027-03-01")).toBe(true); // 60 days
    expect(reminderDue("2027-05-01", null, "2027-03-01")).toBe(false); // 61 days
    expect(reminderDue("2027-04-30", "2027-04-30", "2027-03-10")).toBe(false); // already sent
    expect(reminderDue("2027-04-30", "2026-04-30", "2027-03-10")).toBe(true); // last year's
    expect(reminderDue("2027-02-01", null, "2027-03-01")).toBe(false); // passed
  });

  it("names a licence's state and numbers invoices", () => {
    expect(licenceState({ renewsOn: "2027-04-30", onboarding: false, invoiceOpen: false }, "2027-03-01")).toBe("due");
    expect(licenceState({ renewsOn: "2027-04-30", onboarding: false, invoiceOpen: true }, "2027-03-01")).toBe("invoice_sent");
    expect(licenceState({ renewsOn: "2027-02-28", onboarding: false, invoiceOpen: true }, "2027-03-01")).toBe("overdue");
    expect(licenceState({ renewsOn: "2028-01-01", onboarding: false, invoiceOpen: false }, "2027-03-01")).toBe("active");
    expect(licenceState({ renewsOn: null, onboarding: true, invoiceOpen: false }, "2027-03-01")).toBe("onboarding");
    expect(invoiceNumber(2026, 7)).toBe("LIC-2026-0007");
  });

  it("ends a grant on time and reads the card month", () => {
    const endsAt = new Date("2027-03-01T12:00:00Z");
    expect(supportState({ status: "granted", endsAt, endedAt: null }, new Date("2027-03-01T11:59:59Z"))).toBe("open");
    expect(supportState({ status: "granted", endsAt, endedAt: null }, endsAt)).toBe("ended");
    expect(supportState({ status: "requested", endsAt: null, endedAt: null }, endsAt)).toBe("requested");
    expect(cardExpiryDay("2027-02")).toBe("2027-02-28");
    expect(cardExpiryDay("27/02")).toBeNull();
    expect(alertRecipients({ alertEmails: "a@x.ng, B@x.ng" }, "ops@x.ng")).toEqual(["ops@x.ng", "a@x.ng", "b@x.ng"]);
  });
});

describe("console operations", { timeout: 240_000 }, () => {
  let t: TestDatabase;
  let owner: Owner;
  let support: Owner;

  async function consoleAccount(name: string, email: string, role: "owner" | "support"): Promise<Owner> {
    const made = await makeOwner(name, email, t.db, new Date(), role);
    return { id: made.ownerId, fullName: name, email, role };
  }

  // A school that is live, with an Administrator and a licence renewing on renewsOn.
  async function liveSchool(slug: string, renewsOn: string) {
    const school = await createSchool(t.db, slug);
    await t.db.update(schools).set({ status: "active" }).where(eq(schools.id, school.id));
    const admin = await createUser(t.db, school.id, { email: `head@${slug}.test`, name: `Head ${slug}`, groups: ["administrator"] });
    await t.db.insert(platformLicences).values({
      schoolId: school.id,
      kind: "one_time",
      startsOn: "2026-01-05",
      yearOneEndsOn: renewsOn,
      renewsOn,
      licenceFee: 650_000,
      maintenanceFee: 120_000,
    });
    return { school, admin, actor: await actorFor(t.db, admin) };
  }

  beforeAll(async () => {
    t = await createTestDatabase();
    owner = await consoleAccount("Omobolaji Faruq", "owner@edupilot.test", "owner");
    support = await consoleAccount("Tobi Support", "support@edupilot.test", "support");
    await saveAlertSettings(owner, { alertEmails: "alerts@edupilot.test", alertBackups: true, alertRenewals: true, alertHosting: true, invoiceBankDetails: "GTBank · 0123456789 · Edupilot Ltd" }, t.db);
  }, 900_000);

  afterAll(async () => {
    await t?.drop();
  });

  it("sends the renewal reminder 60 days before, once, to the Administrators and the owner", async () => {
    const now = new Date("2027-03-01T09:00:00Z");
    const due = await liveSchool("renew-due", "2027-04-30");
    await liveSchool("renew-later", "2027-05-01");
    devOutbox().length = 0;
    expect(await sendRenewalReminders(now, t.db)).toBe(1);
    const to = devOutbox().map((m) => m.to);
    expect(to).toContain("head@renew-due.test");
    expect(to).toContain("alerts@edupilot.test");
    expect(to).not.toContain("head@renew-later.test");
    expect(devOutbox().find((m) => m.to === "head@renew-due.test")!.text).toContain("₦120,000");
    // Once only (later the same day; on 2 March the other school is 60 days out in its turn).
    devOutbox().length = 0;
    expect(await sendRenewalReminders(new Date("2027-03-01T18:00:00Z"), t.db)).toBe(0);
    expect(devOutbox()).toHaveLength(0);
    const [licence] = await t.db.select().from(platformLicences).where(eq(platformLicences.schoolId, due.school.id));
    expect(licence.renewalReminderFor).toBe("2027-04-30");
    const audit = await t.db.select().from(platformAudit).where(eq(platformAudit.action, "licence.reminder_sent"));
    expect(audit).toHaveLength(1);
    // The P02 list shows it as due.
    const rows = await listLicences(owner, "2027-03-01", t.db);
    expect(rows.find((r) => r.schoolId === due.school.id)).toMatchObject({ state: "due", stateLabel: "Due in 60 days" });
  });

  it("sends a licence invoice and records the payment (Owner only); the renewal moves on a year", async () => {
    const { school } = await liveSchool("invoice", "2026-09-01");
    await expect(sendLicenceInvoice(support, school.id, "120000", new Date(), t.db)).rejects.toThrow("Support account");
    devOutbox().length = 0;
    const invoice = await sendLicenceInvoice(owner, school.id, "₦650,000", new Date("2026-08-01T10:00:00Z"), t.db);
    expect(invoice.number).toBe("LIC-2026-0001");
    expect(invoice.amount).toBe(650_000);
    expect(devOutbox().map((m) => m.to)).toEqual(["head@invoice.test"]);
    expect(devOutbox()[0].text).toContain("GTBank · 0123456789");
    // First payment: the first period; renews at the end of year one.
    await expect(recordLicencePayment(support, school.id, "15/08/2026", t.db)).rejects.toThrow(InputError);
    await recordLicencePayment(owner, school.id, "15/08/2026", t.db);
    let data = await getLicence(owner, school.id, "2026-08-20", t.db);
    expect(data.licence).toMatchObject({ paidOn: "2026-08-15", renewsOn: "2026-09-01" });
    expect(data.invoices[0].paidOn).toBe("2026-08-15");
    // The next is the maintenance renewal; paying it moves the date on a year.
    expect(data.next).toMatchObject({ from: "2026-09-01", to: "2027-09-01", amount: 120_000, first: false });
    await recordLicencePayment(owner, school.id, "02/09/2026", t.db);
    data = await getLicence(owner, school.id, "2026-09-03", t.db);
    expect(data.licence.renewsOn).toBe("2027-09-01");
    const audit = await t.db.select().from(platformAudit).where(eq(platformAudit.action, "licence.payment_recorded"));
    expect(audit).toHaveLength(2);
  });

  it("support access: granted by the Administrator, every view logged, ends on time", async () => {
    const { school, actor } = await liveSchool("support", "2028-01-01");
    await withSchool(
      school.id,
      async (tx) => {
        const [family] = await tx.insert(families).values({ schoolId: school.id, name: "Obi family", qrToken: "support-family" }).returning();
        await tx.insert(pupils).values({ schoolId: school.id, familyId: family.id, firstName: "Ada", lastName: "Obi", admissionNumber: "SUP-0001", dateOfBirth: "2016-05-01", gender: "female", admissionDate: "2024-09-09" });
      },
      t.db,
    );
    const asked = new Date("2027-03-01T09:00:00Z");
    devOutbox().length = 0;
    // Support may ask; the school decides.
    const grant = await requestSupport(support, { schoolId: school.id, reason: "Report card wrong grade", scope: "pupils", hours: "2" }, asked, t.db);
    expect(devOutbox().map((m) => m.to)).toEqual(["head@support.test"]);
    await expect(viewSupport(support, grant.id, asked, t.db)).rejects.toThrow("not open");
    const granted = new Date("2027-03-01T09:10:00Z");
    await grantSupport(actor, grant.id, granted, t.db);
    await expect(grantSupport(actor, grant.id, granted, t.db)).rejects.toThrow("already been decided");
    const view = await viewSupport(support, grant.id, new Date("2027-03-01T10:00:00Z"), t.db);
    expect(view.page).toMatchObject({ scope: "pupils", rows: [{ name: "Ada Obi", schoolId: "SUP-0001" }] });
    await viewSupport(support, grant.id, new Date("2027-03-01T11:09:59Z"), t.db);
    // On time: two hours after the grant, to the second.
    await expect(viewSupport(support, grant.id, new Date("2027-03-01T11:10:00Z"), t.db)).rejects.toThrow("not open");
    // The school sees both views; so does the console log.
    const seen = await listSupportRequests(actor, new Date("2027-03-01T12:00:00Z"), t.db);
    expect(seen.views).toHaveLength(2);
    expect(seen.views[0]).toMatchObject({ ownerName: "Tobi Support", page: "Read-only: pupils list" });
    expect(seen.grants[0].state).toBe("ended");
    expect((await supportLog(owner, t.db)).filter((v) => v.school === school.name)).toHaveLength(2);
    const audit = await withSchool(school.id, (tx) => tx.select().from(auditLog).where(eq(auditLog.action, "support.granted")), t.db);
    expect(audit).toHaveLength(1);
  });

  it("support access: declined, ended early by either side, and only the school's own requests", async () => {
    const a = await liveSchool("support-a", "2028-01-01");
    const b = await liveSchool("support-b", "2028-01-01");
    const now = new Date("2027-03-02T09:00:00Z");
    const first = await requestSupport(owner, { schoolId: a.school.id, reason: "Fees totals", scope: "fees", hours: "4" }, now, t.db);
    // Another school's Administrator cannot see or grant it (row-level security).
    expect((await listSupportRequests(b.actor, now, t.db)).grants).toHaveLength(0);
    await expect(grantSupport(b.actor, first.id, now, t.db)).rejects.toThrow("no longer exists");
    await declineSupport(a.actor, first.id, now, t.db);
    await expect(viewSupport(owner, first.id, now, t.db)).rejects.toThrow("not open");

    const second = await requestSupport(owner, { schoolId: a.school.id, reason: "Attendance", scope: "attendance", hours: "8" }, now, t.db);
    await grantSupport(a.actor, second.id, now, t.db);
    await endSupportGrant(a.actor, second.id, new Date(now.getTime() + HOUR), t.db);
    await expect(viewSupport(owner, second.id, new Date(now.getTime() + 2 * HOUR), t.db)).rejects.toThrow("not open");

    const third = await requestSupport(owner, { schoolId: a.school.id, reason: "Pupil list", scope: "pupils", hours: "1" }, now, t.db);
    await grantSupport(a.actor, third.id, now, t.db);
    await endSupport(owner, third.id, new Date(now.getTime() + 10 * 60_000), t.db);
    const [row] = await t.db.select().from(supportGrants).where(eq(supportGrants.id, third.id));
    expect(row.endedByName).toBe("Omobolaji Faruq");
    // A school's own role reads only its own view records.
    const views = await withSchool(b.school.id, (tx) => tx.select().from(supportViews), t.db);
    expect(views).toHaveLength(0);
    await expect(requestSupport(owner, { schoolId: a.school.id, reason: "", scope: "pupils", hours: "1" }, now, t.db)).rejects.toThrow(InputError);
    await expect(requestSupport(owner, { schoolId: a.school.id, reason: "x", scope: "results", hours: "1" }, now, t.db)).rejects.toThrow(InputError);
  });

  it("a failed backup raises an alert; no good backup for 26 hours raises one too", async () => {
    devOutbox().length = 0;
    await recordBackupRun({ kind: "hourly", ok: true, detail: "" }, new Date("2027-03-01T08:00:00Z"), t.db);
    expect(devOutbox()).toHaveLength(0);
    await recordBackupRun({ kind: "nightly", ok: false, detail: "pg_dump: connection refused" }, new Date("2027-03-02T01:40:00Z"), t.db);
    expect(devOutbox()).toHaveLength(1);
    expect(devOutbox()[0]).toMatchObject({ to: "alerts@edupilot.test", subject: "Edupilot alert: The nightly backup failed" });
    expect(devOutbox()[0].text).toContain("connection refused");
    await expect(recordBackupRun({ kind: "weekly", ok: true }, new Date(), t.db)).rejects.toThrow(InputError);
    // Within 26 hours of the last good one: quiet. After: one alert that day.
    devOutbox().length = 0;
    expect(await checkBackupsStale(new Date("2027-03-02T09:00:00Z"), t.db)).toBe(false);
    expect(await checkBackupsStale(new Date("2027-03-02T10:30:00Z"), t.db)).toBe(true);
    expect(await checkBackupsStale(new Date("2027-03-02T11:00:00Z"), t.db)).toBe(false);
    expect(devOutbox().map((m) => m.subject)).toEqual(["Edupilot alert: No good backup for 26 hours"]);
    expect(await t.db.select().from(platformBackupRuns)).toHaveLength(2);
  });

  it("hosting bills and the card remind once; releases go staged → live → previous", async () => {
    await expect(addBill(support, { provider: "Vercel", amount: "30000", dueOn: "08/03/2027" }, t.db)).rejects.toThrow(InputError);
    await addBill(owner, { provider: "Vercel", amount: "30000", dueOn: "08/03/2027" }, t.db);
    await addBill(owner, { provider: "Supabase", amount: "40000", dueOn: "30/03/2027" }, t.db);
    await saveCard(owner, { cardLabel: "Visa ending 4421", cardExpires: "2027-03" }, t.db);
    devOutbox().length = 0;
    const now = new Date("2027-03-02T09:00:00Z");
    expect(await sendHostingReminders(now, t.db)).toBe(2); // Vercel in 6 days, card ends 31 Mar
    expect(await sendHostingReminders(now, t.db)).toBe(0);
    const subjects = devOutbox().map((m) => m.subject);
    expect(subjects.some((x) => x.includes("Vercel bill due"))).toBe(true);
    expect(subjects.some((x) => x.includes("Visa ending 4421") && x.includes("expires"))).toBe(true);
    expect(subjects.some((x) => x.includes("Supabase"))).toBe(false);

    await expect(addRelease(support, { version: "v2.4.1", notes: "" }, t.db)).rejects.toThrow(InputError);
    const first = await addRelease(owner, { version: "2.4.1", notes: "Fixes" }, t.db);
    expect(first.version).toBe("v2.4.1");
    await expect(addRelease(owner, { version: "v2.4.1", notes: "" }, t.db)).rejects.toThrow("already");
    await expect(markReleased(owner, first.id, now, t.db)).rejects.toThrow("Tick every release step");
    await setReleaseSteps(owner, first.id, RELEASE_STEPS.map((s) => s.key), t.db);
    await markReleased(owner, first.id, now, t.db);
    const second = await addRelease(owner, { version: "v2.5.0", notes: "Payroll" }, t.db);
    await setReleaseSteps(owner, second.id, RELEASE_STEPS.map((s) => s.key), t.db);
    await markReleased(owner, second.id, new Date(now.getTime() + HOUR), t.db);
    let status = Object.fromEntries((await listReleases(t.db)).map((r) => [r.version, r.status]));
    expect(status).toEqual({ "v2.5.0": "live", "v2.4.1": "previous" });
    await rollBack(owner, new Date(now.getTime() + 2 * HOUR), t.db);
    status = Object.fromEntries((await listReleases(t.db)).map((r) => [r.version, r.status]));
    expect(status).toEqual({ "v2.5.0": "staged", "v2.4.1": "live" });
    const audit = await t.db.select().from(platformAudit).where(eq(platformAudit.action, "release.rolled_back"));
    expect(audit).toHaveLength(1);
  });
});
