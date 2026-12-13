// /print/payslips/[lineId] — the payslip on A4, to print or save as PDF (Figma A19.7 "Download
// PDF"). Outside the menu layout, like receipts; the browser's print dialog makes the PDF.
import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { requireActor } from "@/features/auth/current-user";
import { mayViewPayroll } from "@/features/payroll/rules";
import { getPayslip, payslipText } from "@/features/payroll/service";
import { CardHeader, Field } from "@/features/reports/ui/CardParts";
import { PrintButton } from "@/features/reports/ui/PrintButton";
import styles from "@/features/reports/ui/report-card.module.css";
import feeStyles from "@/features/fees/ui/fees.module.css";
import { InputError } from "@/lib/input-error";

export const metadata: Metadata = { title: "Payslip · Edupilot" };

export default async function PrintPayslipPage({ params }: PageProps<"/print/payslips/[lineId]">) {
  const actor = await requireActor();
  if (!mayViewPayroll(actor)) redirect("/no-access");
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
    <div className={styles.canvas} data-theme={slip.school.theme}>
      <div className={styles.toolbar}>
        <Link href={`/payroll/payslips/${lineId}`}>← Payslip</Link>
        <span className={styles.toolbarTitle}>
          {slip.line.staffName} · {slip.month}
        </span>
        <PrintButton label="Print or save as PDF" />
      </div>
      <main className={styles.sheet}>
        <article className={styles.page} aria-label={`Payslip ${slip.line.staffName}`}>
          <CardHeader school={slip.school} title="Payslip" term={slip.month} />
          <section className={feeStyles.receiptBox}>
            {payslipText(slip).map(([label, value]) => (
              <Field key={label} label={label}>
                {value}
              </Field>
            ))}
            <Field label="Prepared by">{slip.preparedBy}</Field>
          </section>
        </article>
      </main>
    </div>
  );
}
