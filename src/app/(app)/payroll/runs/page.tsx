// /payroll/runs — Payroll runs (Figma A19.5; Director view A19.8, view only). One run per month:
// the Accountant prepares it, then pays it.
import type { Metadata } from "next";
import { ActionForm } from "@/components/ActionForm/ActionForm";
import { PageHeader } from "@/components/PageHeader/PageHeader";
import { StatCard } from "@/components/StatCard/StatCard";
import { StatusChip } from "@/components/StatusChip/StatusChip";
import { Table } from "@/components/Table/Table";
import { requireAnyPermission } from "@/features/auth/current-user";
import { naira, nairaShort } from "@/features/fees/money";
import { startRunAction } from "@/features/payroll/actions";
import { mayManagePayroll, monthLabel } from "@/features/payroll/rules";
import { listRuns } from "@/features/payroll/service";
import styles from "@/features/payroll/ui/payroll.module.css";

export const metadata: Metadata = { title: "Payroll runs · Edupilot" };

export default async function PayrollRunsPage() {
  const actor = await requireAnyPermission("payroll.view", "payroll.manage");
  const manage = mayManagePayroll(actor);
  const today = new Date().toISOString().slice(0, 10);
  const { runs, stats, next } = await listRuns(actor, today);
  return (
    <div className={styles.page}>
      <PageHeader
        title="Payroll runs"
        subtitle={manage ? "One run each month. You prepare it, then pay it." : "View only. The Accountant prepares and pays each run."}
        actions={
          manage && (
            <ActionForm action={startRunAction} submitLabel={`Start ${monthLabel(next).split(" ")[0]} run`} pendingLabel="Starting…" className={styles.inline}>
              <input type="hidden" name="month" value={next} />
            </ActionForm>
          )
        }
      />
      <div className={styles.tiles}>
        <StatCard label="Latest run" value={nairaShort(stats.latestTotal)} />
        <StatCard label="Staff on payroll" value={String(stats.onPayroll)} />
        <StatCard label="Paid so far" value={String(stats.paidSoFar)} />
        <StatCard label="Without pay record" value={String(stats.withoutRecord)} />
      </div>
      <Table
        caption="Payroll runs"
        columns={[
          { key: "label", header: "Month" },
          { key: "staff", header: "Staff" },
          { key: "total", header: "Total" },
          { key: "status", header: "Status" },
          { key: "open", header: "" },
        ]}
        rows={runs.map((r) => ({ ...r, open: "" }))}
        rowKey={(r) => r.id}
        render={{
          label: (r) => <strong>{r.label}</strong>,
          total: (r) => naira(r.total),
          status: (r) => (r.status === "paid" ? <StatusChip tone="success">Paid</StatusChip> : <StatusChip>Draft</StatusChip>),
          open: (r) => <a href={`/payroll/runs/${r.id}`}>Open</a>,
        }}
        empty={manage ? "No runs yet. Add pay records under Pay structure, then start the first run." : "No payroll runs yet."}
      />
    </div>
  );
}
