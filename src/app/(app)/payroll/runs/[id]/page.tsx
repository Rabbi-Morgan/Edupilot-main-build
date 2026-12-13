// /payroll/runs/[id] — one run (Figma A19.6; Director view A19.9, view only with Export). The
// Accountant enters deductions by hand, holds or releases pay, marks people paid, and finally
// marks the run paid, which locks it ("Corrections are made in the next run").
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ActionForm } from "@/components/ActionForm/ActionForm";
import { AlertBanner } from "@/components/AlertBanner/AlertBanner";
import { ButtonLink } from "@/components/Button/ButtonLink";
import { PageHeader } from "@/components/PageHeader/PageHeader";
import { StatCard } from "@/components/StatCard/StatCard";
import { StatusChip } from "@/components/StatusChip/StatusChip";
import { Table } from "@/components/Table/Table";
import { requireAnyPermission } from "@/features/auth/current-user";
import { naira, nairaShort } from "@/features/fees/money";
import { markLinePaidAction, markRunPaidAction, setDeductionsAction, setHeldAction } from "@/features/payroll/actions";
import { formatPayItems, LINE_STATUS_LABEL, mayManagePayroll, totalOf } from "@/features/payroll/rules";
import { getRun } from "@/features/payroll/service";
import styles from "@/features/payroll/ui/payroll.module.css";
import { InputError } from "@/lib/input-error";

export const metadata: Metadata = { title: "Payroll run · Edupilot" };

const UUID = /^[0-9a-f-]{36}$/i;
const TONE = { paid: "success", unpaid: "warning", held: "info" } as const;

export default async function PayrollRunPage({ params }: PageProps<"/payroll/runs/[id]">) {
  const actor = await requireAnyPermission("payroll.view", "payroll.manage");
  const { id } = await params;
  if (!UUID.test(id)) notFound();
  let data;
  try {
    data = await getRun(actor, id);
  } catch (error) {
    if (error instanceof InputError) notFound();
    throw error;
  }
  const { run, lines, totals } = data;
  const manage = mayManagePayroll(actor);
  const open = manage && run.status === "draft";
  return (
    <div className={styles.page}>
      <PageHeader
        title={run.label}
        subtitle={`${run.status === "paid" ? "Paid run" : "Draft run"} · ${lines.length} staff${manage ? "" : " · View only"}`}
        actions={
          <div className={styles.inline}>
            <Link href="/payroll/runs">All runs</Link>
            {manage ? (
              <ButtonLink variant="secondary" href={`/print/bank-schedule/${run.id}`}>
                Bank schedule
              </ButtonLink>
            ) : (
              <ButtonLink variant="secondary" href={`/payroll/runs/${run.id}/export`}>
                Export
              </ButtonLink>
            )}
            {open && totals.unpaid > 0 && (
              <ActionForm action={markRunPaidAction} submitLabel="Mark all paid" pendingLabel="Marking…" className={styles.inline}>
                <input type="hidden" name="runId" value={run.id} />
              </ActionForm>
            )}
          </div>
        }
      />
      <div className={styles.tiles}>
        <StatCard label="Total" value={nairaShort(totals.total)} />
        <StatCard label="Paid" value={String(totals.paid)} />
        <StatCard label="Unpaid" value={String(totals.unpaid)} />
        <StatCard label="Held" value={String(totals.held)} />
      </div>
      <Table
        caption={`${run.label} payroll`}
        columns={[
          { key: "staffName", header: "Staff" },
          { key: "position", header: "Position" },
          { key: "basicSalary", header: "Basic" },
          { key: "allowances", header: "Allowances" },
          { key: "deductions", header: "Deductions" },
          { key: "netPay", header: "Net pay" },
          { key: "status", header: "Status" },
          { key: "act", header: "" },
        ]}
        rows={lines.map((l) => ({ ...l, act: "" }))}
        rowKey={(l) => l.id}
        render={{
          staffName: (l) => <strong>{l.staffName}</strong>,
          basicSalary: (l) => naira(l.basicSalary),
          allowances: (l) => (l.allowances.length ? naira(totalOf(l.allowances)) : "–"),
          deductions: (l) => (l.deductions.length ? naira(totalOf(l.deductions)) : "–"),
          netPay: (l) => <strong>{naira(l.netPay)}</strong>,
          status: (l) => <StatusChip tone={TONE[l.status]}>{LINE_STATUS_LABEL[l.status]}</StatusChip>,
          act: (l) =>
            open && l.status !== "paid" ? (
              <details className={styles.lineDetails}>
                <summary>{l.status === "held" ? "Release" : "Pay"}</summary>
                {l.status === "unpaid" && (
                  <>
                    <ActionForm action={markLinePaidAction} submitLabel="Mark paid" pendingLabel="Marking…">
                      <input type="hidden" name="lineId" value={l.id} />
                    </ActionForm>
                    <ActionForm action={setDeductionsAction} submitLabel="Save deductions" variant="secondary">
                      <input type="hidden" name="lineId" value={l.id} />
                      <label className={styles.label}>
                        Deductions this month
                        <textarea className={styles.textarea} name="deductions" defaultValue={formatPayItems(l.deductions)} placeholder={"One per line, e.g.\nSalary advance, 20000"} />
                      </label>
                    </ActionForm>
                  </>
                )}
                <ActionForm action={setHeldAction} submitLabel={l.status === "held" ? "Release pay" : "Hold pay"} variant="secondary">
                  <input type="hidden" name="lineId" value={l.id} />
                  <input type="hidden" name="held" value={l.status === "held" ? "no" : "yes"} />
                </ActionForm>
              </details>
            ) : (
              <a href={`/payroll/payslips/${l.id}`}>Payslip</a>
            ),
        }}
      />
      {manage ? (
        <p className={styles.note}>Marking a run paid locks it. Corrections are made in the next run, with a note.</p>
      ) : (
        <AlertBanner title={`Prepared by ${run.preparedBy}`}>Changes to pay records and payments are logged with who and when.</AlertBanner>
      )}
    </div>
  );
}
