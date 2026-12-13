// /parent/fees?child= — a child's fees (Figma A09.m4 2050:1183, A09.d3 2052:620): balance due, the
// fee block, each invoice's items and payments, receipts, the school's bank account, and the
// form where the parent enters the bank reference of a transfer (brief 14.2). Figma's "Upload
// proof of payment" is not in this release (docs/BACKLOG.md): the reference is what the
// Accountant checks against the bank.
import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ActionForm } from "@/components/ActionForm/ActionForm";
import { AlertBanner } from "@/components/AlertBanner/AlertBanner";
import { Input } from "@/components/Input/Input";
import { StatusChip } from "@/components/StatusChip/StatusChip";
import { requireActor } from "@/features/auth/current-user";
import { INVOICE_STATUS, PAYMENT_STATUS } from "@/features/fees/ledger-calc";
import { naira } from "@/features/fees/money";
import { claimPaymentAction } from "@/features/portal/actions";
import { mayUsePortal } from "@/features/portal/children";
import { getChildFees } from "@/features/portal/pages";
import { BankDetails } from "@/features/portal/ui/BankDetails";
import { ChildPills } from "@/features/portal/ui/ChildPills";
import { NoChildren } from "@/features/portal/ui/NoChildren";
import styles from "@/features/portal/ui/portal.module.css";
import { formatDay } from "@/lib/format";

export const metadata: Metadata = { title: "Fees · Edupilot" };

const one = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value) || undefined;

export default async function ParentFeesPage({ searchParams }: PageProps<"/parent/fees">) {
  const actor = await requireActor();
  if (!mayUsePortal(actor) || !actor.school.features.fees) redirect("/no-access");
  const childId = one((await searchParams).child);
  const data = await getChildFees(actor, childId);
  if (childId && !data.child) notFound();
  const child = data.child;
  const billed = data.invoices.reduce((sum, i) => sum + i.total, 0);
  const paid = data.invoices.reduce((sum, i) => sum + i.paid, 0);

  return (
    <div className={styles.page}>
      <div>
        <h1 className={styles.greeting}>Fees</h1>
        <p className={styles.lead}>{child ? child.name : actor.schoolName}</p>
      </div>
      {!child || !data.summary ? (
        <NoChildren />
      ) : (
        <>
          <ChildPills items={data.children} current={child} path="/parent/fees" />
          <div className={styles.balance}>
            <p className={styles.balanceNote}>Balance due</p>
            <p className={styles.balanceValue}>{naira(data.summary.balance)}</p>
            <p className={styles.balanceNote}>
              Of {naira(billed)} billed · {naira(paid)} paid
              {data.summary.awaiting > 0 ? ` · ${naira(data.summary.awaiting)} waiting for the school to confirm` : ""}
            </p>
          </div>
          {data.summary.blockedAmount !== null && (
            <AlertBanner tone="danger" title="Results are hidden until school fees are paid">
              {naira(data.summary.blockedAmount)} of school fees is unpaid. {child.firstName}&apos;s report card opens again as soon as the school confirms your payment.
            </AlertBanner>
          )}
          {data.invoices.length === 0 && (
            <div className={styles.card}>
              <p className={styles.meta}>No invoices yet.</p>
            </div>
          )}
          {data.invoices.map((invoice) => {
            const open = invoice.balance - invoice.awaiting;
            const status = INVOICE_STATUS[invoice.status];
            return (
              <section key={invoice.id} className={styles.card} aria-label={`Invoice ${invoice.number}`}>
                <div className={styles.cardHead}>
                  <div>
                    <h2 className={styles.cardTitle}>{invoice.termLabel}</h2>
                    <p className={styles.meta}>
                      <span className={styles.mono}>{invoice.number}</span> · due {formatDay(invoice.dueOn)}
                    </p>
                  </div>
                  <StatusChip tone={status.tone}>{status.label}</StatusChip>
                </div>
                <h3 className={styles.sectionTitle}>Items</h3>
                <ul className={styles.list}>
                  {invoice.lines.map((line) => (
                    <li key={line.id} className={styles.row}>
                      <span className={styles.rowTitle}>{line.name}</span>
                      <span className={styles.amount}>{naira(line.amount)}</span>
                    </li>
                  ))}
                </ul>
                {invoice.payments.length > 0 && (
                  <>
                    <h3 className={styles.sectionTitle}>Payments</h3>
                    <ul className={styles.list}>
                      {invoice.payments.map((p) => {
                        const st = PAYMENT_STATUS[p.status];
                        return (
                          <li key={p.id} className={styles.row}>
                            <div>
                              <p className={styles.rowTitle}>
                                {formatDay(p.transferDate)} · {naira(p.confirmedAmount ?? p.claimedAmount)}
                              </p>
                              <p className={styles.rowMeta}>
                                Reference <span className={styles.mono}>{p.reference}</span>
                                {p.receiptNumber && (
                                  <>
                                    {" · "}
                                    <Link href={`/print/receipts/${p.id}`} className={styles.textLink}>
                                      Receipt
                                    </Link>
                                  </>
                                )}
                              </p>
                            </div>
                            <StatusChip tone={st.tone}>{p.status === "claimed" ? "Waiting for the school" : st.label}</StatusChip>
                          </li>
                        );
                      })}
                    </ul>
                  </>
                )}
                {open > 0 && (
                  <>
                    <h3 className={styles.sectionTitle}>I have paid</h3>
                    <ActionForm action={claimPaymentAction} submitLabel="Send bank reference" pendingLabel="Sending…" className={styles.form}>
                      <input type="hidden" name="childId" value={child.id} />
                      <input type="hidden" name="invoiceId" value={invoice.id} />
                      <Input label="Bank reference" name="reference" required maxLength={60} helper="From your bank's transfer receipt" />
                      <Input label="Amount (₦)" name="amount" required inputMode="numeric" defaultValue={String(open)} />
                      <Input label="Transfer date" name="transferDate" type="date" required max={data.today} defaultValue={data.today} />
                    </ActionForm>
                  </>
                )}
              </section>
            );
          })}
          <BankDetails bank={data.bank} />
        </>
      )}
    </div>
  );
}
