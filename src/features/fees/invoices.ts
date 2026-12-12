// Invoices (Figma A08, A08.2): issuing a term's invoices, the fees overview with its tabs, and
// one invoice with its payments.
//   - Issue invoices: "View fees and revenue" (Accountant, Director).
//   - Open invoices: that, "Record payments" or "Override the fee block" (access.ts).
//   - Term and session totals: "View fees and revenue" only (plan S9 acceptance).
// S12: a pupil on a bus also gets the zone fee as a line (transport/fees.ts).
// An invoice is a snapshot: names and amounts are copied from the fee items when it is issued.
import { desc, eq, inArray, sql } from "drizzle-orm";
import { getDb, type Db } from "@/db/client";
import { classArms, classes, feeItems, guardians, invoiceLines, invoices, payments, pupils, terms } from "@/db/schema";
import { withSchool, type TenantTx } from "@/db/tenant";
import { auditAs } from "@/features/audit/record";
import { assertCan, can, type Actor } from "@/features/permissions/actor";
import { reportTerm, type ReportTerm } from "@/features/reports/access";
import { InputError } from "@/lib/input-error";
import { assertInvoices } from "./access";
import { overrideInForce } from "./block-rule";
import { blockedFrom, feeToday, invoiceBlockInfo, overridesFor } from "./block";
import { bankDetails, invoiceEmail, payerEmail, sendFeeEmails, type FeeEmail } from "./emails";
import { itemApplies } from "./items";
import { feeLinesNet } from "./ledger-calc";
import { loadInvoice, loadInvoices, type InvoiceRow, type PaymentRow } from "./ledger";
import { addDays } from "./money";
import { busLinesForTerm } from "@/features/transport/fees";

// "INV-1001", "INV-1002", … per school.
async function nextInvoiceNumber(tx: TenantTx): Promise<number> {
  const rows = await tx.select({ number: invoices.number }).from(invoices);
  const used = rows.map((r) => Number(r.number.replace(/\D/g, ""))).filter(Number.isFinite);
  return Math.max(1000, ...used) + 1;
}

export type IssueResult = { issued: number; alreadyHad: number; nothingToBill: number };

export async function issueInvoices(actor: Actor, termId: string, now = new Date(), db: Db = getDb()): Promise<IssueResult> {
  assertCan(actor, "fees.view");
  const emails: FeeEmail[] = [];
  const result = await withSchool(
    actor.schoolId,
    async (tx) => {
      const [term] = await tx.select().from(terms).where(eq(terms.id, termId));
      if (!term) throw new InputError("Choose the term to bill.");
      const { today, dueDays } = await feeToday(tx, now);
      const items = await tx.select().from(feeItems).where(eq(feeItems.status, "active")).orderBy(feeItems.createdAt);

      const people = await tx
        .select({
          id: pupils.id,
          firstName: pupils.firstName,
          lastName: pupils.lastName,
          familyId: pupils.familyId,
          classId: classArms.classId,
          level: classes.level,
        })
        .from(pupils)
        .leftJoin(classArms, eq(classArms.id, pupils.classArmId))
        .leftJoin(classes, eq(classes.id, classArms.classId))
        .where(eq(pupils.status, "active"))
        .orderBy(pupils.lastName, pupils.firstName);
      const bus = await busLinesForTerm(tx, term, people.map((p) => p.id));
      if (items.length === 0 && bus.size === 0) throw new InputError("Add at least one active fee item first (Fees → Fee items).");
      const billed = new Set((await tx.select({ pupilId: invoices.pupilId }).from(invoices).where(eq(invoices.termId, termId))).map((r) => r.pupilId));

      // Items billed before, for "once a session" and "once per pupil".
      const before = await tx
        .select({ pupilId: invoices.pupilId, feeItemId: invoiceLines.feeItemId, sessionId: terms.sessionId })
        .from(invoiceLines)
        .innerJoin(invoices, eq(invoices.id, invoiceLines.invoiceId))
        .innerJoin(terms, eq(terms.id, invoices.termId))
        .where(eq(invoiceLines.kind, "fee"));
      const hadEver = new Set(before.map((b) => `${b.pupilId}:${b.feeItemId}`));
      const hadThisSession = new Set(before.filter((b) => b.sessionId === term.sessionId).map((b) => `${b.pupilId}:${b.feeItemId}`));

      const bank = await bankDetails(tx);
      const termLabel = (await reportTerm(tx, termId)).term.label;
      let number = await nextInvoiceNumber(tx);
      let issued = 0;
      let nothingToBill = 0;
      let totalBilled = 0;
      for (const pupil of people) {
        if (billed.has(pupil.id)) continue;
        const itemLines = items.filter((item) => {
          if (!itemApplies(item, { id: pupil.id, classId: pupil.classId, level: pupil.level })) return false;
          const key = `${pupil.id}:${item.id}`;
          if (item.schedule === "once") return !hadEver.has(key);
          if (item.schedule === "session") return !hadThisSession.has(key);
          return true;
        });
        const busLine = bus.get(pupil.id);
        const lines = [
          ...itemLines.map((item) => ({ feeItemId: item.id as string | null, name: item.name, amount: item.amount, blocksAccess: item.blocksAccess, allowInstalments: item.allowInstalments })),
          ...(busLine ? [{ feeItemId: null, name: busLine.name, amount: busLine.amount, blocksAccess: false, allowInstalments: false }] : []),
        ];
        if (lines.length === 0) {
          nothingToBill += 1;
          continue;
        }
        const invoiceNumber = `INV-${number++}`;
        const dueOn = addDays(today, dueDays);
        const [invoice] = await tx
          .insert(invoices)
          .values({ schoolId: actor.schoolId, pupilId: pupil.id, termId, number: invoiceNumber, issuedOn: today, dueOn, issuedBy: actor.userId })
          .returning({ id: invoices.id });
        await tx.insert(invoiceLines).values(
          lines.map((line) => ({ schoolId: actor.schoolId, invoiceId: invoice.id, kind: "fee" as const, ...line, createdBy: actor.userId })),
        );
        const total = lines.reduce((sum, l) => sum + l.amount, 0);
        totalBilled += total;
        issued += 1;
        const to = await payerEmail(tx, pupil.familyId);
        if (to) {
          emails.push(
            invoiceEmail({
              to,
              schoolName: bank.schoolName,
              number: invoiceNumber,
              pupilName: `${pupil.firstName} ${pupil.lastName}`,
              termLabel,
              lines,
              total,
              dueOn,
              bank,
            }),
          );
        }
      }
      if (issued > 0) {
        await auditAs(tx, actor, {
          action: "invoices.issued",
          summary: `Issued ${issued} invoice${issued === 1 ? "" : "s"} for ${termLabel}`,
          recordType: "term",
          recordId: termId,
          recordLabel: termLabel,
          newValue: { invoices: issued, totalBilled },
        });
      }
      return { issued, alreadyHad: billed.size, nothingToBill };
    },
    db,
  );
  await sendFeeEmails(actor.schoolId, emails, db);
  return result;
}

export type Totals = { billed: number; collected: number; outstanding: number; invoices: number; owing: number };

function totalsOf(list: InvoiceRow[]): Totals {
  const billed = list.reduce((sum, i) => sum + i.total, 0);
  const collected = list.reduce((sum, i) => sum + i.paid, 0);
  return { billed, collected, outstanding: billed - collected, invoices: list.length, owing: new Set(list.filter((i) => i.balance > 0).map((i) => i.pupilId)).size };
}

export type ClaimRow = PaymentRow & { invoiceId: string; invoiceNumber: string; pupilName: string; className: string };

export type FeesOverview = {
  term: ReportTerm;
  terms: ReportTerm[];
  today: string;
  invoices: InvoiceRow[];
  // Every claim waiting for confirmation, whatever the term.
  toConfirm: ClaimRow[];
  // Confirmed and reversed payments on this term's invoices.
  receipts: ClaimRow[];
  // Only for "View fees and revenue" (Accountant, Director).
  termTotals: Totals | null;
  sessionTotals: Totals | null;
  blockedCount: number;
};

function claimsOf(list: InvoiceRow[], wanted: (p: PaymentRow) => boolean): ClaimRow[] {
  return list.flatMap((i) =>
    i.payments.filter(wanted).map((p) => ({ ...p, invoiceId: i.id, invoiceNumber: i.number, pupilName: i.pupilName, className: i.className })),
  );
}

export async function getFeesOverview(actor: Actor, termId: string | undefined, now = new Date(), db: Db = getDb()): Promise<FeesOverview> {
  assertInvoices(actor);
  return withSchool(
    actor.schoolId,
    async (tx) => {
      const { today, weeks } = await feeToday(tx, now);
      const { term, terms: list } = await reportTerm(tx, termId);
      const [sessionRow] = await tx.select({ sessionId: terms.sessionId }).from(terms).where(eq(terms.id, term.id));
      // Every invoice once: the session's and term's are taken from it, and so is the fee block.
      const everyInvoice = await loadInvoices(tx, undefined, today);
      const sessionInvoices = everyInvoice.filter((i) => i.sessionId === sessionRow.sessionId);
      const termInvoices = sessionInvoices.filter((i) => i.termId === term.id);
      // Claims can be on any term's invoice (a parent may pay last term's balance late).
      const claimed = await invoicesWithClaims(tx, today);
      const seesTotals = can(actor, "fees.view");
      return {
        term,
        terms: list,
        today,
        invoices: termInvoices,
        toConfirm: claimsOf(claimed, (p) => p.status === "claimed"),
        receipts: claimsOf(termInvoices, (p) => p.status === "confirmed" || p.status === "reversed"),
        termTotals: seesTotals ? totalsOf(termInvoices) : null,
        sessionTotals: seesTotals ? totalsOf(sessionInvoices) : null,
        blockedCount: (await blockedFrom(tx, everyInvoice, today, weeks)).size,
      };
    },
    db,
  );
}

// What the home dashboards need about fees: this term's totals by class level, and the claims
// waiting for confirmation. The totals are added up in the database (termRevenue) by the same
// rule as loadInvoices, so the home and /fees agree without loading 12,000 invoices.
export async function getFeesHomeSummary(actor: Actor, now = new Date(), db: Db = getDb()) {
  assertInvoices(actor);
  return withSchool(
    actor.schoolId,
    async (tx) => {
      const { today } = await feeToday(tx, now);
      const { term } = await reportTerm(tx, undefined);
      const seesRevenue = can(actor, "fees.view");
      const [byLevel, claimed] = await Promise.all([seesRevenue ? termRevenue(tx, term.id) : [], invoicesWithClaims(tx, today)]);
      const termTotals: Totals | null = seesRevenue
        ? byLevel.reduce(
            (sum, l) => ({
              billed: sum.billed + l.billed,
              collected: sum.collected + l.collected,
              outstanding: sum.outstanding + l.billed - l.collected,
              invoices: sum.invoices + l.invoices,
              owing: sum.owing + l.owing,
            }),
            { billed: 0, collected: 0, outstanding: 0, invoices: 0, owing: 0 },
          )
        : null;
      return {
        term,
        byLevel: seesRevenue ? byLevel : null,
        toConfirm: claimsOf(claimed, (p) => p.status === "claimed"),
        termTotals,
      };
    },
    db,
  );
}

export type LevelSums = { level: string | null; invoices: number; billed: number; collected: number; owing: number };

// One term's invoices added up per class level, in SQL. Same rule as loadInvoices:
//   total = each fee line plus its adjustments, never below zero; paid = confirmed payments.
// `owing` counts pupils with something left to pay (a pupil has one level, so the levels add up).
export async function termRevenue(tx: TenantTx, termId: string): Promise<LevelSums[]> {
  const rows = await tx.execute<{ level: string | null; invoices: string; billed: string; collected: string; owing: string }>(sql`
    with term_invoices as (
      select ${invoices.id} as id, ${invoices.pupilId} as pupil_id from ${invoices} where ${invoices.termId} = ${termId}
    ),
    adjusted as (
      select ${invoiceLines.adjustsLineId} as line_id, sum(${invoiceLines.amount}) as amount
      from ${invoiceLines} join term_invoices t on t.id = ${invoiceLines.invoiceId}
      where ${invoiceLines.kind} = 'adjustment'
      group by ${invoiceLines.adjustsLineId}
    ),
    totals as (
      select ${invoiceLines.invoiceId} as invoice_id, sum(greatest(0, ${invoiceLines.amount} + coalesce(a.amount, 0))) as total
      from ${invoiceLines} join term_invoices t on t.id = ${invoiceLines.invoiceId}
      left join adjusted a on a.line_id = ${invoiceLines.id}
      where ${invoiceLines.kind} = 'fee'
      group by ${invoiceLines.invoiceId}
    ),
    paid as (
      select ${payments.invoiceId} as invoice_id, sum(coalesce(${payments.confirmedAmount}, 0)) as paid
      from ${payments} join term_invoices t on t.id = ${payments.invoiceId}
      where ${payments.status} = 'confirmed'
      group by ${payments.invoiceId}
    )
    select ${classes.level} as level,
      count(*) as invoices,
      coalesce(sum(coalesce(totals.total, 0)), 0) as billed,
      coalesce(sum(coalesce(paid.paid, 0)), 0) as collected,
      count(distinct case when coalesce(totals.total, 0) > coalesce(paid.paid, 0) then t.pupil_id end) as owing
    from term_invoices t
    join ${pupils} on ${pupils.id} = t.pupil_id
    left join ${classArms} on ${classArms.id} = ${pupils.classArmId}
    left join ${classes} on ${classes.id} = ${classArms.classId}
    left join totals on totals.invoice_id = t.id
    left join paid on paid.invoice_id = t.id
    group by ${classes.level}
  `);
  // Sums come back as text (bigint), so turn them into numbers here.
  return [...rows].map((r) => ({ level: r.level, invoices: Number(r.invoices), billed: Number(r.billed), collected: Number(r.collected), owing: Number(r.owing) }));
}

async function invoicesWithClaims(tx: TenantTx, today: string): Promise<InvoiceRow[]> {
  const rows = await tx.selectDistinct({ id: payments.invoiceId }).from(payments).where(eq(payments.status, "claimed"));
  return rows.length ? loadInvoices(tx, inArray(invoices.id, rows.map((r) => r.id)), today) : [];
}

export type InvoicePage = {
  invoice: InvoiceRow;
  today: string;
  payer: { name: string; relationship: string; phone: string; email: string } | null;
  block: ReturnType<typeof invoiceBlockInfo> & { overridden: boolean };
  overrides: Awaited<ReturnType<typeof overridesFor>>;
  feeLines: ReturnType<typeof feeLinesNet>;
  bank: Awaited<ReturnType<typeof bankDetails>>;
};

export async function getInvoicePage(actor: Actor, invoiceId: string, now = new Date(), db: Db = getDb()): Promise<InvoicePage | null> {
  assertInvoices(actor);
  return withSchool(
    actor.schoolId,
    async (tx) => {
      const { today, weeks } = await feeToday(tx, now);
      const invoice = await loadInvoice(tx, invoiceId, today);
      if (!invoice) return null;
      const [payer] = await tx
        .select({ name: guardians.fullName, relationship: guardians.relationship, phone: guardians.phone, email: guardians.email, isPrimary: guardians.isPrimary })
        .from(guardians)
        .where(eq(guardians.familyId, invoice.familyId))
        .orderBy(desc(guardians.isPrimary), guardians.createdAt);
      const overrides = await overridesFor(tx, [invoice.pupilId]);
      const info = invoiceBlockInfo(invoice, weeks, today);
      const overridden = overrides.some((o) => overrideInForce(o, today));
      return {
        invoice,
        today,
        payer: payer ?? null,
        block: { ...info, overridden },
        overrides,
        feeLines: feeLinesNet(invoice.lines),
        bank: await bankDetails(tx),
      };
    },
    db,
  );
}
