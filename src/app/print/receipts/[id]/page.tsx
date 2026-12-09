// /print/receipts/[id] — the receipt for one confirmed payment, at A4 (Figma A08.3, A08.m4).
// Outside the menu layout so it prints cleanly; "Print or save as PDF" opens the browser's print
// dialog (no PDF library, as for report cards). The receipt and the invoice are two documents
// (owner's choice): the invoice asks for payment, the receipt proves it.
// Parents (S11) open receipts of their own children's payments from the portal's Fees page.
import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { requireActor } from "@/features/auth/current-user";
import { mayOpenInvoices } from "@/features/fees/access";
import { naira } from "@/features/fees/money";
import { getReceipt } from "@/features/fees/receipt";
import { getMyReceipt } from "@/features/portal/account";
import { mayUsePortal, NotYourChildError } from "@/features/portal/children";
import feeStyles from "@/features/fees/ui/fees.module.css";
import { CardHeader, Field } from "@/features/reports/ui/CardParts";
import { PrintButton } from "@/features/reports/ui/PrintButton";
import styles from "@/features/reports/ui/report-card.module.css";
import { formatDateTime, formatDay } from "@/lib/format";
import { InputError } from "@/lib/input-error";

export const metadata: Metadata = { title: "Receipt · Edupilot" };

const UUID = /^[0-9a-f-]{36}$/i;

export default async function ReceiptPage({ params }: PageProps<"/print/receipts/[id]">) {
  const actor = await requireActor();
  const staff = mayOpenInvoices(actor);
  if (!staff && !mayUsePortal(actor)) redirect("/no-access");
  const { id } = await params;
  if (!UUID.test(id)) notFound();
  let receipt;
  try {
    receipt = staff ? await getReceipt(actor, id) : await getMyReceipt(actor, id);
  } catch (error) {
    if (error instanceof InputError || error instanceof NotYourChildError) notFound();
    throw error;
  }
  const { school, invoice, payment } = receipt;
  const reversed = payment.status === "reversed";
  return (
    <div className={styles.canvas} data-theme={school.theme}>
      <div className={styles.toolbar}>
        {staff ? <Link href={`/fees/invoices/${invoice.id}`}>← Invoice {invoice.number}</Link> : <Link href={`/parent/fees?child=${invoice.pupilId}`}>← Fees</Link>}
        <span className={styles.toolbarTitle}>
          Receipt {payment.receiptNumber} · {invoice.pupilName}
        </span>
        <PrintButton label="Print or save as PDF" />
      </div>
      <main className={styles.sheet}>
        <article className={styles.page} aria-label={`Receipt ${payment.receiptNumber}`}>
          <CardHeader school={school} title="Receipt" term={`No. ${payment.receiptNumber}`} />
          <section className={feeStyles.receiptBox}>
            <Field label="Received from">{receipt.receivedFrom || "–"}</Field>
            <Field label="Date">{formatDay(payment.transferDate)}</Field>
            <Field label="Invoice">{invoice.number}</Field>
            <Field label="Pupil">
              {invoice.pupilName} · {invoice.className}
            </Field>
            <Field label="Method">Bank transfer · {payment.reference}</Field>
            <Field label="Session">{invoice.termLabel}</Field>
          </section>
          <table className={feeStyles.receiptTable}>
            <thead>
              <tr>
                <th scope="col">Description</th>
                <th scope="col">Billed</th>
                <th scope="col">Paid now</th>
              </tr>
            </thead>
            <tbody>
              {receipt.lines.map((l) => (
                <tr key={l.id}>
                  <td>{l.name}</td>
                  <td>{naira(l.billed)}</td>
                  <td>{naira(l.paidNow)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <dl className={feeStyles.receiptSums}>
            <dt className={feeStyles.sumStrong}>Amount received</dt>
            <dd className={feeStyles.sumBig}>{naira(payment.confirmedAmount ?? 0)}</dd>
            <dt>Total billed</dt>
            <dd>{naira(invoice.total)}</dd>
            <dt>Balance outstanding</dt>
            <dd>{naira(receipt.balanceAfter)}</dd>
          </dl>
          <footer className={feeStyles.receiptFooter}>
            <div>
              <p className={styles.reportTitle}>Thank you for your payment.</p>
              <p className={styles.small}>This receipt is valid once confirmed by the school accounts office.</p>
            </div>
            <p className={`${feeStyles.stamp} ${reversed ? feeStyles.stampReversed : ""}`}>
              {reversed ? `Reversed: ${payment.note}` : `Confirmed by ${payment.decidedByName} · ${formatDateTime(payment.decidedAt)}`}
            </p>
          </footer>
        </article>
      </main>
    </div>
  );
}
