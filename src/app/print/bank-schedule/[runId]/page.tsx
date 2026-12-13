// /print/bank-schedule/[runId] — Bank schedule (Figma A19.6 "Bank schedule"): every staff member
// to pay this run with full account details, on A4 to hand to the bank. Owner's choice: a
// printable list, not a bank upload file (plan: no bank file export). Accountant only.
import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Table } from "@/components/Table/Table";
import { requireActor } from "@/features/auth/current-user";
import { naira } from "@/features/fees/money";
import { mayManagePayroll } from "@/features/payroll/rules";
import { getBankSchedule } from "@/features/payroll/service";
import { CardHeader } from "@/features/reports/ui/CardParts";
import { PrintButton } from "@/features/reports/ui/PrintButton";
import styles from "@/features/reports/ui/report-card.module.css";
import { InputError } from "@/lib/input-error";

export const metadata: Metadata = { title: "Bank schedule · Edupilot" };

export default async function BankSchedulePage({ params }: PageProps<"/print/bank-schedule/[runId]">) {
  const actor = await requireActor();
  if (!mayManagePayroll(actor)) redirect("/no-access");
  const { runId } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(runId)) notFound();
  let data;
  try {
    data = await getBankSchedule(actor, runId);
  } catch (error) {
    if (error instanceof InputError) notFound();
    throw error;
  }
  return (
    <div className={styles.canvas} data-theme={data.school.theme}>
      <div className={styles.toolbar}>
        <Link href={`/payroll/runs/${runId}`}>← {data.month} run</Link>
        <span className={styles.toolbarTitle}>Bank schedule · {data.month}</span>
        <PrintButton label="Print or save as PDF" />
      </div>
      <main className={styles.sheet}>
        <article className={styles.page} aria-label={`Bank schedule ${data.month}`}>
          <CardHeader school={data.school} title="Bank schedule" term={`${data.month} · ${data.lines.length} staff · ${naira(data.total)}`} />
          <Table
            caption={`Bank schedule ${data.month}`}
            columns={[
              { key: "staffName", header: "Staff" },
              { key: "accountName", header: "Account name" },
              { key: "bankName", header: "Bank" },
              { key: "accountNumber", header: "Account number" },
              { key: "netPay", header: "Amount", align: "right" },
            ]}
            rows={data.lines}
            rowKey={(l) => l.id}
            render={{ netPay: (l) => naira(l.netPay), accountNumber: (l) => l.accountNumber || "No account on record" }}
          />
        </article>
      </main>
    </div>
  );
}
