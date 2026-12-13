// S24 Licences and renewals (Figma P02, phone P02.m): every school's licence, renewal dates,
// licence invoices, recording payments and the 60-day renewal reminder.
//
// CENTRAL PLATFORM DATA (platform_licences, platform_licence_invoices) on the owner connection.
// CROSS-SCHOOL ACCESS: platform console: the school's name, status, a pupil count and its
// Administrators' names and emails (to send invoices and reminders), never its records.
// Sending invoices and recording payments are for the Owner only (assertOwnerRole).
import { and, asc, count, desc, eq, inArray, isNull, ne, sql } from "drizzle-orm";
import { getDb, type Db, type DbOrTx } from "@/db/client";
import { groups, platformLicenceInvoices, platformLicences, pupils, schools, userGroups, users, type SchoolStatus } from "@/db/schema";
import { sendEmail } from "@/features/email/send";
import { naira, parseAmount } from "@/features/fees/money";
import { parseDate, todayIso } from "@/lib/dates";
import { formatDay } from "@/lib/format";
import { escapeHtml } from "@/lib/html";
import { InputError } from "@/lib/input-error";
import { assertOwnerRole, type Owner } from "./accounts";
import { readSettings, sendAlertOnce } from "./alerts";
import { recordPlatformAudit } from "./audit";
import { addYears, invoiceNumber, licenceState, reminderDue, renewalAmount, REMINDER_DAYS, stateLabel, type LicenceState } from "./licence-rules";

const AUTOMATIC = { id: null, fullName: "Edupilot (automatic)" };

export type LicenceRow = {
  schoolId: string;
  name: string;
  status: SchoolStatus;
  pupils: number;
  kind: "one_time" | "annual";
  renewsOn: string | null;
  amount: number;
  state: LicenceState;
  stateLabel: string;
};

// P02 table and tiles.
export async function listLicences(_owner: Owner, today = todayIso(), db: Db = getDb()): Promise<LicenceRow[]> {
  // CROSS-SCHOOL ACCESS: platform console (school name and status with its licence).
  const rows = await db
    .select({ licence: platformLicences, name: schools.name, status: schools.status })
    .from(platformLicences)
    .innerJoin(schools, eq(schools.id, platformLicences.schoolId))
    .orderBy(asc(schools.name));
  if (rows.length === 0) return [];
  const ids = rows.map((r) => r.licence.schoolId);
  // CROSS-SCHOOL ACCESS: platform console (a count per school, no pupil details).
  const counts = await db
    .select({ schoolId: pupils.schoolId, n: count() })
    .from(pupils)
    .where(and(eq(pupils.status, "active"), inArray(pupils.schoolId, ids)))
    .groupBy(pupils.schoolId);
  const open = await db
    .select({ schoolId: platformLicenceInvoices.schoolId })
    .from(platformLicenceInvoices)
    .where(and(inArray(platformLicenceInvoices.schoolId, ids), isNull(platformLicenceInvoices.paidOn), sql`${platformLicenceInvoices.sentAt} is not null`));
  const pupilsOf = new Map(counts.map((c) => [c.schoolId, Number(c.n)]));
  const openFor = new Set(open.map((o) => o.schoolId));
  return rows.map(({ licence, name, status }) => {
    const state = licenceState({ renewsOn: licence.renewsOn, onboarding: status === "onboarding", invoiceOpen: openFor.has(licence.schoolId) }, today);
    return {
      schoolId: licence.schoolId,
      name,
      status,
      pupils: pupilsOf.get(licence.schoolId) ?? 0,
      kind: licence.kind,
      renewsOn: licence.renewsOn,
      // Year one is included in a one-time licence: nothing more is due until it ends.
      amount: status === "onboarding" || !licence.paidOn ? licence.licenceFee : renewalAmount(licence),
      state,
      stateLabel: stateLabel(state, licence.renewsOn, today),
    };
  });
}

export function licenceTotals(rows: LicenceRow[], today = todayIso()) {
  const year = today.slice(0, 4);
  return {
    active: rows.filter((r) => r.status !== "onboarding").length,
    onboarding: rows.filter((r) => r.status === "onboarding").length,
    dueSoon: rows.filter((r) => r.state === "due" || (r.state === "invoice_sent" && r.status !== "onboarding")).length,
    overdue: rows.filter((r) => r.state === "overdue").length,
    // Renewals that fall in this calendar year, and how many schools.
    dueThisYear: rows.filter((r) => r.status !== "onboarding" && r.renewsOn?.startsWith(year)).reduce((sum, r) => sum + r.amount, 0),
    dueThisYearSchools: rows.filter((r) => r.status !== "onboarding" && r.renewsOn?.startsWith(year)).length,
  };
}

// The school's Administrators who can receive email (invited or active).
async function adminEmails(db: DbOrTx, schoolId: string): Promise<string[]> {
  // CROSS-SCHOOL ACCESS: platform console (the Administrators' emails, for invoices and reminders).
  const rows = await db
    .select({ email: users.email })
    .from(users)
    .innerJoin(userGroups, eq(userGroups.userId, users.id))
    .innerJoin(groups, and(eq(groups.id, userGroups.groupId), eq(groups.key, "administrator")))
    .where(and(eq(users.schoolId, schoolId), ne(users.status, "disabled")));
  return [...new Set(rows.map((r) => r.email))];
}

async function loadLicence(db: DbOrTx, schoolId: string) {
  // CROSS-SCHOOL ACCESS: platform console.
  const [row] = await db
    .select({ licence: platformLicences, name: schools.name, status: schools.status })
    .from(platformLicences)
    .innerJoin(schools, eq(schools.id, platformLicences.schoolId))
    .where(eq(platformLicences.schoolId, schoolId));
  if (!row) throw new InputError("This school has no licence yet.");
  return row;
}

// The period the next invoice or payment covers: the first period (start → end of year one)
// until the licence has been paid once, then the year from the renewal date.
function nextPeriod(licence: typeof platformLicences.$inferSelect): { from: string; to: string; amount: number; first: boolean } {
  if (!licence.paidOn) return { from: licence.startsOn, to: licence.yearOneEndsOn, amount: licence.licenceFee, first: true };
  const from = licence.renewsOn ?? licence.yearOneEndsOn;
  return { from, to: addYears(from, 1), amount: renewalAmount(licence), first: false };
}

export async function getLicence(owner: Owner, schoolId: string, today = todayIso(), db: Db = getDb()) {
  const row = await loadLicence(db, schoolId);
  const invoices = await db
    .select()
    .from(platformLicenceInvoices)
    .where(eq(platformLicenceInvoices.schoolId, schoolId))
    .orderBy(desc(platformLicenceInvoices.createdAt));
  const invoiceOpen = invoices.some((i) => i.sentAt && !i.paidOn);
  const state = licenceState({ renewsOn: row.licence.renewsOn, onboarding: row.status === "onboarding", invoiceOpen }, today);
  return {
    school: { id: schoolId, name: row.name, status: row.status },
    licence: row.licence,
    next: nextPeriod(row.licence),
    state,
    stateLabel: stateLabel(state, row.licence.renewsOn, today),
    invoices,
    admins: await adminEmails(db, schoolId),
    canEdit: owner.role === "owner",
  };
}

// "Send invoice": a licence invoice for the next period, emailed to the school's Administrators
// with the bank details from the alert settings. The owner types the amount (plan: no prices are
// fixed in the code); it starts at the licence's fee.
export async function sendLicenceInvoice(owner: Owner, schoolId: string, amountInput: string, now = new Date(), db: Db = getDb()) {
  assertOwnerRole(owner);
  const amount = parseAmount(amountInput, "the invoice amount");
  const made = await db.transaction(async (tx) => {
    const row = await loadLicence(tx, schoolId);
    const to = await adminEmails(tx, schoolId);
    if (to.length === 0) throw new InputError("This school has no Administrator with an email yet.");
    const period = nextPeriod(row.licence);
    const year = now.getUTCFullYear();
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext('licence-invoice-number'))`);
    const [{ n }] = await tx
      .select({ n: count() })
      .from(platformLicenceInvoices)
      .where(sql`${platformLicenceInvoices.number} like ${`LIC-${year}-%`}`);
    const [invoice] = await tx
      .insert(platformLicenceInvoices)
      .values({ schoolId, number: invoiceNumber(year, Number(n) + 1), periodFrom: period.from, periodTo: period.to, amount, sentTo: to.join(", "), sentAt: now, createdBy: owner.fullName })
      .returning();
    await recordPlatformAudit(tx, {
      owner,
      action: "licence.invoice_sent",
      summary: `Sent licence invoice ${invoice.number} for ${naira(amount)} to ${row.name}`,
      school: { id: schoolId, name: row.name },
      newValue: { number: invoice.number, amount, periodFrom: period.from, periodTo: period.to, sentTo: to },
    });
    return { invoice, schoolName: row.name, to };
  });
  const settings = await readSettings(db);
  const { invoice } = made;
  const lines = [
    `Licence invoice ${invoice.number} · ${made.schoolName}`,
    `Period: ${formatDay(invoice.periodFrom)} to ${formatDay(invoice.periodTo)}`,
    `Amount: ${naira(invoice.amount)}`,
    settings.invoiceBankDetails ? `Pay to: ${settings.invoiceBankDetails}` : "",
    `Please use ${invoice.number} as the payment reference.`,
  ].filter(Boolean);
  for (const to of made.to) {
    await sendEmail({
      to,
      subject: `Edupilot licence invoice ${invoice.number}`,
      text: lines.join("\n"),
      html: lines.map((l) => `<p>${escapeHtml(l)}</p>`).join(""),
    });
  }
  return invoice;
}

// "Record payment" (Owner only): the paid date; an open invoice is marked paid; after the first
// period, the renewal date moves on a year.
export async function recordLicencePayment(owner: Owner, schoolId: string, paidOnInput: string, db: Db = getDb()): Promise<void> {
  assertOwnerRole(owner);
  const paidOn = parseDate(paidOnInput);
  if (!paidOn) throw new InputError("Enter the date the payment arrived, as DD/MM/YYYY.");
  if (paidOn > todayIso()) throw new InputError("The payment date cannot be in the future.");
  await db.transaction(async (tx) => {
    const row = await loadLicence(tx, schoolId);
    const period = nextPeriod(row.licence);
    const renewsOn = period.first ? row.licence.yearOneEndsOn : period.to;
    await tx.update(platformLicences).set({ paidOn, renewsOn }).where(eq(platformLicences.schoolId, schoolId));
    const paidInvoices = await tx
      .update(platformLicenceInvoices)
      .set({ paidOn })
      .where(and(eq(platformLicenceInvoices.schoolId, schoolId), isNull(platformLicenceInvoices.paidOn)))
      .returning({ number: platformLicenceInvoices.number });
    await recordPlatformAudit(tx, {
      owner,
      action: "licence.payment_recorded",
      summary: `Recorded the licence payment of ${row.name} on ${formatDay(paidOn)}; renews ${formatDay(renewsOn)}`,
      school: { id: schoolId, name: row.name },
      oldValue: { paidOn: row.licence.paidOn, renewsOn: row.licence.renewsOn },
      newValue: { paidOn, renewsOn, invoices: paidInvoices.map((i) => i.number) },
    });
  });
}

export async function getInvoice(_owner: Owner, invoiceId: string, db: Db = getDb()) {
  const [row] = await db
    .select({ invoice: platformLicenceInvoices, school: schools.name })
    .from(platformLicenceInvoices)
    .innerJoin(schools, eq(schools.id, platformLicenceInvoices.schoolId))
    .where(eq(platformLicenceInvoices.id, invoiceId));
  if (!row) return null;
  return { ...row, bankDetails: (await readSettings(db)).invoiceBankDetails };
}

export async function listInvoices(_owner: Owner, db: Db = getDb()) {
  return db
    .select({ invoice: platformLicenceInvoices, school: schools.name })
    .from(platformLicenceInvoices)
    .innerJoin(schools, eq(schools.id, platformLicenceInvoices.schoolId))
    .orderBy(desc(platformLicenceInvoices.createdAt))
    .limit(200);
}

// The tick (once a day is enough; every run is safe): the 60-day renewal reminder to the
// school's Administrators, and a copy to the platform alert recipients.
export async function sendRenewalReminders(now = new Date(), db: Db = getDb()): Promise<number> {
  const today = now.toISOString().slice(0, 10);
  // CROSS-SCHOOL ACCESS: platform console job (licences with their school name).
  const rows = await db
    .select({ licence: platformLicences, name: schools.name, status: schools.status })
    .from(platformLicences)
    .innerJoin(schools, eq(schools.id, platformLicences.schoolId))
    .where(ne(schools.status, "onboarding"));
  let sent = 0;
  for (const { licence, name } of rows) {
    if (!reminderDue(licence.renewsOn, licence.renewalReminderFor, today)) continue;
    const renewsOn = licence.renewsOn!;
    const amount = renewalAmount(licence);
    const text = [
      `${name}'s Edupilot licence renews on ${formatDay(renewsOn)}.`,
      amount ? `The renewal is ${naira(amount)}. An invoice will follow.` : "An invoice will follow.",
      "Thank you for using Edupilot.",
    ].join("\n");
    await db.transaction(async (tx) => {
      // Claim the reminder first, so two ticks at once cannot both send it.
      const claimed = await tx
        .update(platformLicences)
        .set({ renewalReminderFor: renewsOn })
        .where(and(eq(platformLicences.id, licence.id), sql`${platformLicences.renewalReminderFor} is distinct from ${renewsOn}`))
        .returning({ id: platformLicences.id });
      if (claimed.length === 0) return;
      for (const to of await adminEmails(tx, licence.schoolId)) {
        await sendEmail({ to, subject: `Your Edupilot licence renews on ${formatDay(renewsOn)}`, text, html: text.split("\n").map((l) => `<p>${escapeHtml(l)}</p>`).join("") });
      }
      await recordPlatformAudit(tx, {
        owner: AUTOMATIC,
        action: "licence.reminder_sent",
        summary: `Sent the ${REMINDER_DAYS}-day renewal reminder to ${name} (renews ${formatDay(renewsOn)})`,
        school: { id: licence.schoolId, name },
      });
      sent += 1;
    });
    await sendAlertOnce({ kind: "renewal", key: `${licence.schoolId}:${renewsOn}`, subject: `${name} renews on ${formatDay(renewsOn)}`, text }, db);
  }
  return sent;
}

export function licencesCsv(rows: LicenceRow[]): string[][] {
  return [
    ["School", "Pupils", "Licence", "Renews", "Amount", "Status"],
    ...rows.map((r) => [r.name, String(r.pupils), r.kind === "one_time" ? "One-time + maintenance" : "Annual", r.renewsOn ?? "", String(r.amount), r.stateLabel]),
  ];
}
