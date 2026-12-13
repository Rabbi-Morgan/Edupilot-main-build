// /console/invoice/[id] — a licence invoice on A4, to print or save as PDF (S24: "Send invoice"
// with a printable copy). Outside the console menu, like the school's receipts; the browser's
// print dialog makes the PDF. Edupilot's own invoice, so no school theme.
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { naira } from "@/features/fees/money";
import feeStyles from "@/features/fees/ui/fees.module.css";
import { getInvoice } from "@/features/platform/licences";
import { requireOwner } from "@/features/platform/session";
import { Field } from "@/features/reports/ui/CardParts";
import { PrintButton } from "@/features/reports/ui/PrintButton";
import styles from "@/features/reports/ui/report-card.module.css";
import { formatDay, formatWhen } from "@/lib/format";

export const metadata: Metadata = { title: "Licence invoice · Edupilot", robots: { index: false } };

export default async function LicenceInvoicePrintPage({ params }: PageProps<"/console/invoice/[id]">) {
  const owner = await requireOwner();
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const found = await getInvoice(owner, id);
  if (!found) notFound();
  const { invoice, school, bankDetails } = found;
  return (
    <div className={styles.canvas}>
      <div className={styles.toolbar}>
        <Link href={`/console/licences/${invoice.schoolId}`}>← Licence</Link>
        <span className={styles.toolbarTitle}>{invoice.number}</span>
        <PrintButton label="Print or save as PDF" />
      </div>
      <main className={styles.sheet}>
        <article className={styles.page} aria-label={`Licence invoice ${invoice.number}`}>
          <header className={styles.header}>
            <div className={styles.schoolBlock}>
              <span className={styles.schoolName}>Edupilot</span>
              <span className={styles.schoolLine}>School management licence</span>
            </div>
            <div className={styles.titleBlock}>
              <span className={styles.reportTitle}>Licence invoice</span>
              <span className={styles.termTitle}>{invoice.number}</span>
            </div>
          </header>
          <section className={feeStyles.receiptBox}>
            <Field label="School">{school}</Field>
            <Field label="Period">{formatDay(invoice.periodFrom)} to {formatDay(invoice.periodTo)}</Field>
            <Field label="Amount">{naira(invoice.amount)}</Field>
            <Field label="Pay to">{bankDetails || "—"}</Field>
            <Field label="Reference">{invoice.number}</Field>
            <Field label="Sent">{invoice.sentAt ? formatWhen(invoice.sentAt) : "—"}</Field>
            <Field label="Status">{invoice.paidOn ? `Paid ${formatDay(invoice.paidOn)}` : "Not paid yet"}</Field>
          </section>
        </article>
      </main>
    </div>
  );
}
