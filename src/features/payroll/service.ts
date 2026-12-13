// S23 basic payroll (Figma A19.4–A19.10): pay records, monthly runs, paying, payslips. The
// Accountant prepares and pays (payroll.manage); the Director views (payroll.view); the
// Administrator has neither. Both permissions go off with the school's payroll switch. Every
// change to a pay record and every payment writes an audit record in the same transaction.
import { and, asc, count, desc, eq, inArray, ne, sql } from "drizzle-orm";
import { getDb, type Db } from "@/db/client";
import { payRecords, payrollLines, payrollRuns, staff, users, type PayItem } from "@/db/schema";
import { withSchool, type TenantTx } from "@/db/tenant";
import { auditAs } from "@/features/audit/record";
import { sendEmail } from "@/features/email/send";
import { naira, parseAmount } from "@/features/fees/money";
import { assertCan, ForbiddenError, type Actor } from "@/features/permissions/actor";
import { schoolOf } from "@/features/reports/cards";
import { escapeHtml } from "@/lib/html";
import { InputError } from "@/lib/input-error";
import { maskAccount, monthLabel, monthStart, netPay, nextMonth, totalOf } from "./rules";

function assertView(actor: Actor) {
  if (!actor.permissions.has("payroll.view") && !actor.permissions.has("payroll.manage")) throw new ForbiddenError("payroll.view");
}

// ----- Pay structure (A19.4) and pay record (A19.10) -----

export async function listPayStructure(actor: Actor, db: Db = getDb()) {
  assertCan(actor, "payroll.manage");
  return withSchool(
    actor.schoolId,
    async (tx) => {
      const rows = await tx
        .select({
          staffId: staff.id,
          name: staff.fullName,
          position: staff.position,
          status: staff.status,
          basic: payRecords.basicSalary,
          allowances: payRecords.allowances,
          bank: payRecords.bankName,
          account: payRecords.accountNumber,
        })
        .from(staff)
        .leftJoin(payRecords, eq(payRecords.staffId, staff.id))
        .where(ne(staff.status, "left"))
        .orderBy(asc(staff.fullName));
      return rows.map((r) => ({ ...r, account: maskAccount(r.account ?? ""), allowancesTotal: totalOf(r.allowances ?? []) }));
    },
    db,
  );
}

export async function getPayRecord(actor: Actor, staffId: string, db: Db = getDb()) {
  assertCan(actor, "payroll.manage");
  return withSchool(
    actor.schoolId,
    async (tx) => {
      const [person] = await tx.select({ id: staff.id, name: staff.fullName, position: staff.position }).from(staff).where(eq(staff.id, staffId));
      if (!person) throw new InputError("That staff member no longer exists.");
      const [record] = await tx.select().from(payRecords).where(eq(payRecords.staffId, staffId));
      return { person, record: record ?? null };
    },
    db,
  );
}

export type PayRecordInput = { basicSalary: string; allowances: PayItem[]; payDay: string; bankName: string; accountNumber: string; accountName: string };

export async function savePayRecord(actor: Actor, staffId: string, input: PayRecordInput, db: Db = getDb()): Promise<void> {
  assertCan(actor, "payroll.manage");
  const basicSalary = parseAmount(input.basicSalary, "the basic salary");
  const accountNumber = input.accountNumber.replace(/\s/g, "");
  if (accountNumber && !/^\d{10}$/.test(accountNumber)) throw new InputError("Enter the 10-digit account number (NUBAN), or leave it empty.");
  const values = {
    basicSalary,
    allowances: input.allowances,
    payDay: input.payDay.trim(),
    bankName: input.bankName.trim(),
    accountNumber,
    accountName: input.accountName.trim(),
  };
  await withSchool(
    actor.schoolId,
    async (tx) => {
      const [person] = await tx.select({ name: staff.fullName }).from(staff).where(eq(staff.id, staffId));
      if (!person) throw new InputError("That staff member no longer exists.");
      const [old] = await tx.select().from(payRecords).where(eq(payRecords.staffId, staffId));
      if (old) await tx.update(payRecords).set({ ...values, updatedAt: new Date() }).where(eq(payRecords.id, old.id));
      else await tx.insert(payRecords).values({ schoolId: actor.schoolId, staffId, ...values });
      // The audit keeps the account number masked, as everywhere outside the pay record.
      const shown = (r: typeof values) => ({ ...r, accountNumber: maskAccount(r.accountNumber) });
      await auditAs(tx, actor, {
        action: old ? "payroll.pay_record_changed" : "payroll.pay_record_added",
        summary: `${old ? "Changed" : "Added"} the pay record of ${person.name}`,
        recordType: "staff",
        recordId: staffId,
        recordLabel: person.name,
        oldValue: old ? shown(old) : null,
        newValue: shown(values),
      });
    },
    db,
  );
}

// ----- Runs (A19.5, A19.8) -----

async function runTotals(tx: TenantTx, runIds: string[]) {
  if (runIds.length === 0) return new Map<string, { staff: number; total: number; paid: number }>();
  const rows = await tx
    .select({
      runId: payrollLines.runId,
      staff: count(),
      total: sql<number>`coalesce(sum(${payrollLines.netPay}) filter (where ${payrollLines.status} <> 'held'), 0)::int`,
      paid: sql<number>`(count(*) filter (where ${payrollLines.status} = 'paid'))::int`,
    })
    .from(payrollLines)
    .where(inArray(payrollLines.runId, runIds))
    .groupBy(payrollLines.runId);
  return new Map(rows.map((r) => [r.runId, { staff: r.staff, total: r.total, paid: r.paid }]));
}

export async function listRuns(actor: Actor, today: string, db: Db = getDb()) {
  assertView(actor);
  return withSchool(
    actor.schoolId,
    async (tx) => {
      const runs = await tx.select().from(payrollRuns).orderBy(desc(payrollRuns.month));
      const totals = await runTotals(tx, runs.map((r) => r.id));
      const people = await tx
        .select({ id: staff.id, record: payRecords.id })
        .from(staff)
        .leftJoin(payRecords, eq(payRecords.staffId, staff.id))
        .where(ne(staff.status, "left"));
      const latest = runs[0];
      const latestTotals = latest ? totals.get(latest.id) : undefined;
      return {
        runs: runs.map((r) => ({ id: r.id, month: r.month, label: monthLabel(r.month), status: r.status, ...(totals.get(r.id) ?? { staff: 0, total: 0, paid: 0 }) })),
        stats: {
          latestTotal: latestTotals?.total ?? 0,
          onPayroll: people.filter((p) => p.record).length,
          paidSoFar: latestTotals?.paid ?? 0,
          withoutRecord: people.filter((p) => !p.record).length,
        },
        next: nextMonth(latest?.month ?? null, today),
      };
    },
    db,
  );
}

// A new run: every staff member with a pay record who has not left. On leave starts held.
export async function startRun(actor: Actor, monthInput: string, db: Db = getDb()): Promise<{ id: string }> {
  assertCan(actor, "payroll.manage");
  const month = monthStart(monthInput);
  return withSchool(
    actor.schoolId,
    async (tx) => {
      const [taken] = await tx.select({ id: payrollRuns.id }).from(payrollRuns).where(eq(payrollRuns.month, month));
      if (taken) throw new InputError(`There is already a ${monthLabel(month)} run.`);
      const people = await tx
        .select({ person: staff, record: payRecords })
        .from(staff)
        .innerJoin(payRecords, eq(payRecords.staffId, staff.id))
        .where(ne(staff.status, "left"));
      if (people.length === 0) throw new InputError("Add a pay record for at least one staff member first.");
      const [run] = await tx.insert(payrollRuns).values({ schoolId: actor.schoolId, month, preparedBy: actor.userId }).returning({ id: payrollRuns.id });
      await tx.insert(payrollLines).values(
        people.map(({ person, record }) => ({
          schoolId: actor.schoolId,
          runId: run.id,
          staffId: person.id,
          staffName: person.fullName,
          position: person.position,
          email: person.email,
          bankName: record.bankName,
          accountNumber: record.accountNumber,
          accountName: record.accountName,
          basicSalary: record.basicSalary,
          allowances: record.allowances,
          deductions: [],
          netPay: netPay(record.basicSalary, record.allowances, []),
          status: person.status === "on_leave" ? ("held" as const) : ("unpaid" as const),
        })),
      );
      await auditAs(tx, actor, {
        action: "payroll.run_started",
        summary: `Started the ${monthLabel(month)} payroll run for ${people.length} staff`,
        recordType: "payroll_run",
        recordId: run.id,
        recordLabel: monthLabel(month),
      });
      return run;
    },
    db,
  );
}

export async function getRun(actor: Actor, runId: string, db: Db = getDb()) {
  assertView(actor);
  return withSchool(
    actor.schoolId,
    async (tx) => {
      const [run] = await tx
        .select({ run: payrollRuns, preparedBy: users.fullName })
        .from(payrollRuns)
        .leftJoin(users, eq(users.id, payrollRuns.preparedBy))
        .where(eq(payrollRuns.id, runId));
      if (!run) throw new InputError("That payroll run no longer exists.");
      const lines = await tx.select().from(payrollLines).where(eq(payrollLines.runId, runId)).orderBy(asc(payrollLines.staffName));
      const payable = lines.filter((l) => l.status !== "held");
      return {
        run: { ...run.run, label: monthLabel(run.run.month), preparedBy: run.preparedBy ?? "a former user" },
        lines: lines.map((l) => ({ ...l, accountNumber: maskAccount(l.accountNumber) })),
        totals: {
          total: totalOf(payable.map((l) => ({ name: "", amount: l.netPay }))),
          paid: lines.filter((l) => l.status === "paid").length,
          unpaid: lines.filter((l) => l.status === "unpaid").length,
          held: lines.filter((l) => l.status === "held").length,
        },
      };
    },
    db,
  );
}

// A line the Accountant may still change: its run is a draft and the line is not paid.
async function openLine(tx: TenantTx, lineId: string) {
  const [row] = await tx
    .select({ line: payrollLines, runStatus: payrollRuns.status, month: payrollRuns.month })
    .from(payrollLines)
    .innerJoin(payrollRuns, eq(payrollRuns.id, payrollLines.runId))
    .where(eq(payrollLines.id, lineId));
  if (!row) throw new InputError("That pay line no longer exists.");
  if (row.runStatus === "paid") throw new InputError("This run is paid and locked. Make corrections in the next run.");
  if (row.line.status === "paid") throw new InputError(`${row.line.staffName} is already paid for ${monthLabel(row.month)}.`);
  return row;
}

export async function setDeductions(actor: Actor, lineId: string, deductions: PayItem[], db: Db = getDb()): Promise<void> {
  assertCan(actor, "payroll.manage");
  await withSchool(
    actor.schoolId,
    async (tx) => {
      const { line, month } = await openLine(tx, lineId);
      const net = netPay(line.basicSalary, line.allowances, deductions);
      if (net < 0) throw new InputError("Deductions cannot be more than the pay.");
      await tx.update(payrollLines).set({ deductions, netPay: net }).where(eq(payrollLines.id, lineId));
      await auditAs(tx, actor, {
        action: "payroll.deductions_changed",
        summary: `Changed ${line.staffName}'s deductions for ${monthLabel(month)}: net pay ${naira(net)}`,
        recordType: "payroll_line",
        recordId: lineId,
        recordLabel: line.staffName,
        oldValue: { deductions: line.deductions, netPay: line.netPay },
        newValue: { deductions, netPay: net },
      });
    },
    db,
  );
}

export async function setHeld(actor: Actor, lineId: string, held: boolean, db: Db = getDb()): Promise<void> {
  assertCan(actor, "payroll.manage");
  await withSchool(
    actor.schoolId,
    async (tx) => {
      const { line, month } = await openLine(tx, lineId);
      const status = held ? "held" : "unpaid";
      if (line.status === status) return;
      await tx.update(payrollLines).set({ status }).where(eq(payrollLines.id, lineId));
      await auditAs(tx, actor, {
        action: held ? "payroll.line_held" : "payroll.line_released",
        summary: `${held ? "Held" : "Released"} ${line.staffName}'s pay for ${monthLabel(month)}`,
        recordType: "payroll_line",
        recordId: lineId,
        recordLabel: line.staffName,
        oldValue: { status: line.status },
        newValue: { status },
      });
    },
    db,
  );
}

export async function markLinePaid(actor: Actor, lineId: string, now = new Date(), db: Db = getDb()): Promise<void> {
  assertCan(actor, "payroll.manage");
  await withSchool(
    actor.schoolId,
    async (tx) => {
      const { line, month } = await openLine(tx, lineId);
      if (line.status === "held") throw new InputError(`${line.staffName}'s pay is held. Release it first.`);
      await tx.update(payrollLines).set({ status: "paid", paidAt: now }).where(eq(payrollLines.id, lineId));
      await auditAs(tx, actor, {
        action: "payroll.line_paid",
        summary: `Marked ${line.staffName} paid ${naira(line.netPay)} for ${monthLabel(month)}`,
        recordType: "payroll_line",
        recordId: lineId,
        recordLabel: line.staffName,
        oldValue: { status: line.status },
        newValue: { status: "paid", netPay: line.netPay },
      });
    },
    db,
  );
}

// "Mark all paid": every unpaid line is paid and the run is locked (held lines stay held).
export async function markRunPaid(actor: Actor, runId: string, now = new Date(), db: Db = getDb()): Promise<number> {
  assertCan(actor, "payroll.manage");
  return withSchool(
    actor.schoolId,
    async (tx) => {
      const [run] = await tx.select().from(payrollRuns).where(eq(payrollRuns.id, runId));
      if (!run) throw new InputError("That payroll run no longer exists.");
      if (run.status === "paid") throw new InputError("This run is already paid.");
      const paid = await tx
        .update(payrollLines)
        .set({ status: "paid", paidAt: now })
        .where(and(eq(payrollLines.runId, runId), eq(payrollLines.status, "unpaid")))
        .returning({ net: payrollLines.netPay });
      await tx.update(payrollRuns).set({ status: "paid", paidAt: now }).where(eq(payrollRuns.id, runId));
      const total = paid.reduce((sum, l) => sum + l.net, 0);
      await auditAs(tx, actor, {
        action: "payroll.run_paid",
        summary: `Marked the ${monthLabel(run.month)} run paid: ${paid.length} staff, ${naira(total)}`,
        recordType: "payroll_run",
        recordId: runId,
        recordLabel: monthLabel(run.month),
        oldValue: { status: "draft" },
        newValue: { status: "paid", staffPaid: paid.length, total },
      });
      return paid.length;
    },
    db,
  );
}

// ----- Payslip (A19.7), bank schedule, export -----

export async function getPayslip(actor: Actor, lineId: string, db: Db = getDb()) {
  assertView(actor);
  return withSchool(
    actor.schoolId,
    async (tx) => {
      const [row] = await tx
        .select({ line: payrollLines, run: payrollRuns, preparedBy: users.fullName })
        .from(payrollLines)
        .innerJoin(payrollRuns, eq(payrollRuns.id, payrollLines.runId))
        .leftJoin(users, eq(users.id, payrollRuns.preparedBy))
        .where(eq(payrollLines.id, lineId));
      if (!row) throw new InputError("That payslip no longer exists.");
      return {
        school: await schoolOf(tx),
        month: monthLabel(row.run.month),
        runId: row.run.id,
        line: { ...row.line, accountNumber: maskAccount(row.line.accountNumber) },
        preparedBy: row.preparedBy ?? "a former user",
      };
    },
    db,
  );
}

export function payslipText(slip: Awaited<ReturnType<typeof getPayslip>>): string[][] {
  const l = slip.line;
  return [
    ["Staff", l.staffName],
    ["Position", l.position],
    ["Bank", [l.bankName, l.accountNumber].filter(Boolean).join(" · ")],
    ["Basic salary", naira(l.basicSalary)],
    ...l.allowances.map((a) => [a.name, naira(a.amount)]),
    ...l.deductions.map((d) => [`Less: ${d.name}`, naira(-d.amount)]),
    ["Net pay", naira(l.netPay)],
    ["Status", l.status === "paid" && l.paidAt ? `Paid on ${l.paidAt.toISOString().slice(0, 10)}` : l.status === "held" ? "Held" : "Not paid yet"],
  ];
}

// "Send to staff": the payslip by email to the staff member's email on their staff record.
export async function sendPayslip(actor: Actor, lineId: string, db: Db = getDb()): Promise<string> {
  assertCan(actor, "payroll.manage");
  const slip = await getPayslip(actor, lineId, db);
  if (!slip.line.email) throw new InputError(`${slip.line.staffName} has no email on their staff record.`);
  const rows = payslipText(slip);
  await sendEmail({
    to: slip.line.email,
    subject: `Your payslip for ${slip.month} · ${slip.school.name}`,
    text: [slip.school.name, `PAYSLIP · ${slip.month}`, "", ...rows.map(([k, v]) => `${k}: ${v}`)].join("\n"),
    html: `<p><strong>${escapeHtml(slip.school.name)}</strong><br>PAYSLIP · ${escapeHtml(slip.month)}</p><table>${rows
      .map(([k, v]) => `<tr><td>${escapeHtml(k)}</td><td><strong>${escapeHtml(v)}</strong></td></tr>`)
      .join("")}</table>`,
  });
  await withSchool(
    actor.schoolId,
    (tx) =>
      auditAs(tx, actor, {
        action: "payroll.payslip_sent",
        summary: `Sent ${slip.line.staffName}'s ${slip.month} payslip by email`,
        recordType: "payroll_line",
        recordId: lineId,
        recordLabel: slip.line.staffName,
      }),
    db,
  );
  return slip.line.email;
}

// Bank schedule: the full account numbers, for the Accountant to hand to the bank.
export async function getBankSchedule(actor: Actor, runId: string, db: Db = getDb()) {
  assertCan(actor, "payroll.manage");
  return withSchool(
    actor.schoolId,
    async (tx) => {
      const [run] = await tx.select().from(payrollRuns).where(eq(payrollRuns.id, runId));
      if (!run) throw new InputError("That payroll run no longer exists.");
      const lines = await tx
        .select()
        .from(payrollLines)
        .where(and(eq(payrollLines.runId, runId), ne(payrollLines.status, "held")))
        .orderBy(asc(payrollLines.staffName));
      return { school: await schoolOf(tx), month: monthLabel(run.month), lines, total: lines.reduce((s, l) => s + l.netPay, 0) };
    },
    db,
  );
}

// Director's "Export" (A19.9): CSV of the run, account numbers masked.
export async function exportRunCsv(actor: Actor, runId: string, db: Db = getDb()): Promise<{ name: string; rows: string[][] }> {
  const { run, lines } = await getRun(actor, runId, db);
  return {
    name: `payroll-${run.month.slice(0, 7)}.csv`,
    rows: [
      ["Staff", "Position", "Basic", "Allowances", "Deductions", "Net pay", "Status", "Bank", "Account"],
      ...lines.map((l) => [
        l.staffName,
        l.position,
        String(l.basicSalary),
        String(totalOf(l.allowances)),
        String(totalOf(l.deductions)),
        String(l.netPay),
        l.status,
        l.bankName,
        l.accountNumber,
      ]),
    ],
  };
}
