// /payroll/payslips/[lineId] — Payslip (Figma A19.7, phone A19.m4). "Download PDF" opens the A4
// page to print or save as PDF (no PDF library); "Send to staff" emails it (Accountant only).
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ActionForm } from "@/components/ActionForm/ActionForm";
import { ButtonLink } from "@/components/Button/ButtonLink";
import { PageHeader } from "@/components/PageHeader/PageHeader";
import { requireAnyPermission } from "@/features/auth/current-user";
import { sendPayslipAction } from "@/features/payroll/actions";
import { mayManagePayroll } from "@/features/payroll/rules";
import { getPayslip, payslipText } from "@/features/payroll/service";
import styles from "@/features/payroll/ui/payroll.module.css";
import { InputError } from "@/lib/input-error";

export const metadata: Metadata = { title: "Payslip · Edupilot" };

export default async function PayslipPage({ params }: PageProps<"/payroll/payslips/[lineId]">) {
  const actor = await requireAnyPermission("payroll.view", "payroll.manage");
  const { lineId } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(lineId)) notFound();
  let slip;
  try {
    slip = await getPayslip(actor, lineId);
  } catch (error) {
    if (error instanceof InputError) notFound();
    throw error;
  }
  return (
    <div className={styles.page}>
      <PageHeader
        title="Payslip"
        subtitle={`${slip.line.staffName} · ${slip.month}`}
        actions={
          <div className={styles.inline}>
            <Link href={`/payroll/runs/${slip.runId}`}>{slip.month} run</Link>
            <ButtonLink variant="secondary" href={`/print/payslips/${lineId}`}>
              Download PDF
            </ButtonLink>
            {mayManagePayroll(actor) && (
              <ActionForm action={sendPayslipAction} submitLabel="Send to staff" pendingLabel="Sending…" className={styles.inline}>
                <input type="hidden" name="lineId" value={lineId} />
              </ActionForm>
            )}
          </div>
        }
      />
      <section className={`${styles.card} ${styles.slip}`} aria-label="Payslip">
        <p className={styles.slipTitle}>{slip.school.name}</p>
        <p className={styles.note}>PAYSLIP · {slip.month}</p>
        <dl className={styles.slipRows}>
          {payslipText(slip).map(([label, value]) => (
            <div key={label} style={{ display: "contents" }}>
              <dt>{label}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
        <p className={styles.note}>Prepared by {slip.preparedBy}</p>
      </section>
    </div>
  );
}
