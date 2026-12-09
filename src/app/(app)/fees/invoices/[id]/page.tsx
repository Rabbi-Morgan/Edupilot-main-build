// /fees/invoices/[id] — one invoice (Figma A08.2 / A08.m2): items billed, adjustments, payments,
// the payer, and the fee block. Forms on the page, each for the people allowed to use it:
//   - Record payment (the parent's bank reference): "Record payments";
//   - Confirm / reject / reverse: "Confirm payments" (Accountant, Director);
//   - Adjustment and instalment plan: "View fees and revenue" (Accountant, Director);
//   - Lift the fee block: "Override the fee block" (Administration, Accountant, Director).
// Figma's "Send reminder" is later work (S10 messages, docs/BACKLOG.md).
import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { AlertBanner } from "@/components/AlertBanner/AlertBanner";
import { Input } from "@/components/Input/Input";
import { PageHeader } from "@/components/PageHeader/PageHeader";
import { Select } from "@/components/Select/Select";
import { StatusChip } from "@/components/StatusChip/StatusChip";
import { Table } from "@/components/Table/Table";
import { requireActor } from "@/features/auth/current-user";
import { mayOpenInvoices } from "@/features/fees/access";
import { addAdjustmentAction, overrideFeeBlockAction, recordPaymentAction, reversePaymentAction, setInstalmentPlanAction } from "@/features/fees/actions";
import { ADJUSTMENT_TYPES, adjustmentLabel } from "@/features/fees/adjustments";
import { planOnSchedule } from "@/features/fees/block-rule";
import { getInvoicePage } from "@/features/fees/invoices";
import { confirmedPayments } from "@/features/fees/ledger";
import { INVOICE_STATUS, PAYMENT_STATUS } from "@/features/fees/ledger-calc";
import { naira } from "@/features/fees/money";
import { ActionForm } from "@/components/ActionForm/ActionForm";
import { ConfirmPanel } from "@/features/fees/ui/ConfirmPanel";
import feeStyles from "@/features/fees/ui/fees.module.css";
import { can } from "@/features/permissions/actor";
import styles from "@/features/pupils/ui/people.module.css";
import { formatDateTime, formatDay } from "@/lib/format";

export const metadata: Metadata = { title: "Invoice · Edupilot" };

const UUID = /^[0-9a-f-]{36}$/i;

const SAVED: Record<string, string> = {
  recorded: "Payment recorded. The Accountant or the Director confirms it.",
  confirmed: "Payment confirmed. The receipt is ready.",
  rejected: "Payment rejected.",
  reversed: "Payment reversed. The balance is back on the invoice.",
  adjusted: "Adjustment added.",
  plan: "Instalment plan approved.",
  override: "Fee block lifted for this pupil.",
};

export default async function InvoicePage({ params, searchParams }: PageProps<"/fees/invoices/[id]">) {
  const actor = await requireActor();
  if (!mayOpenInvoices(actor)) redirect("/no-access");
  const { id } = await params;
  if (!UUID.test(id)) notFound();
  const { saved } = await searchParams;
  const data = await getInvoicePage(actor, id);
  if (!data) notFound();
  const { invoice, today } = data;
  const status = INVOICE_STATUS[invoice.status];
  const claim = invoice.payments.find((p) => p.status === "claimed");
  const allowsPlan = invoice.lines.some((l) => l.kind === "fee" && l.allowInstalments);
  const paid = confirmedPayments(invoice.payments);
  const savedText = typeof saved === "string" ? SAVED[saved] : undefined;

  return (
    <div className={styles.page}>
      <PageHeader title={`Invoice ${invoice.number}`} subtitle={`${invoice.pupilName} · ${invoice.className} · ${invoice.termLabel}`} />
      <p>
        <Link className={feeStyles.link} href={`/fees?term=${invoice.termId}`}>
          ← Fees and payments
        </Link>
      </p>
      {savedText && <AlertBanner tone="success" title={savedText} />}

      <div className={feeStyles.split}>
        <div className={feeStyles.column}>
          <section className={styles.card} aria-label="Items billed">
            <div className={feeStyles.cardHead}>
              <div>
                <h2 className={styles.cardTitle}>Items billed</h2>
                <p className={styles.muted}>
                  Issued {formatDay(invoice.issuedOn)} · Due {formatDay(invoice.dueOn)}
                </p>
              </div>
              <StatusChip tone={status.tone}>{status.label}</StatusChip>
            </div>
            <Table
              caption="Items billed"
              columns={[
                { key: "name", header: "Item" },
                { key: "amount", header: "Amount", align: "right" },
              ]}
              rows={invoice.lines}
              rowKey={(r) => r.id}
              render={{
                name: (r) =>
                  r.kind === "fee" ? (
                    <strong>{r.name}</strong>
                  ) : (
                    <span>
                      {r.name}
                      <span className={feeStyles.reason}> · {adjustmentLabel(r.adjustmentType)}: {r.reason}</span>
                    </span>
                  ),
                amount: (r) => naira(r.amount),
              }}
            />
            <dl className={feeStyles.sums}>
              <dt>Total billed</dt>
              <dd>{naira(invoice.total)}</dd>
              <dt>Paid so far</dt>
              <dd>{naira(invoice.paid)}</dd>
              {invoice.awaiting > 0 && (
                <>
                  <dt>Awaiting confirmation</dt>
                  <dd>{naira(invoice.awaiting)}</dd>
                </>
              )}
              <dt className={feeStyles.sumStrong}>Balance</dt>
              <dd className={feeStyles.sumBig}>{naira(invoice.balance)}</dd>
            </dl>
          </section>

          <section className={styles.card} aria-label="Payments">
            <div>
              <h2 className={styles.cardTitle}>Payments</h2>
              <p className={styles.muted}>Only the Accountant and the Director can confirm a payment.</p>
            </div>
            <Table
              caption="Payments"
              columns={[
                { key: "transferDate", header: "Date" },
                { key: "reference", header: "Reference" },
                { key: "claimedAmount", header: "Amount" },
                { key: "status", header: "Status" },
                { key: "receiptNumber", header: "Receipt" },
              ]}
              rows={invoice.payments}
              rowKey={(r) => r.id}
              render={{
                transferDate: (r) => formatDay(r.transferDate),
                reference: (r) => <span className={styles.mono}>{r.reference}</span>,
                claimedAmount: (r) => naira(r.confirmedAmount ?? r.claimedAmount),
                status: (r) => (
                  <span>
                    <StatusChip tone={PAYMENT_STATUS[r.status].tone}>{PAYMENT_STATUS[r.status].label}</StatusChip>
                    {r.note && <span className={feeStyles.reason}> {r.note}</span>}
                  </span>
                ),
                receiptNumber: (r) =>
                  r.receiptNumber ? (
                    <Link className={feeStyles.link} href={`/print/receipts/${r.id}`}>
                      {r.receiptNumber}
                    </Link>
                  ) : (
                    "–"
                  ),
              }}
              empty="No payments yet."
            />
            {can(actor, "payments.confirm") && invoice.payments.some((p) => p.status === "confirmed") && (
              <details className={feeStyles.details}>
                <summary>Reverse a confirmed payment</summary>
                <ActionForm action={reversePaymentAction} submitLabel="Reverse payment" variant="danger">
                  <input type="hidden" name="invoiceId" value={invoice.id} />
                  <Select
                    label="Payment"
                    name="paymentId"
                    options={invoice.payments
                      .filter((p) => p.status === "confirmed")
                      .map((p) => ({ value: p.id, label: `${p.receiptNumber} · ${naira(p.confirmedAmount ?? 0)} · ${p.reference}` }))}
                  />
                  <Input label="Reason (required)" name="reason" required maxLength={300} helper="e.g. The transfer was returned by the bank" />
                </ActionForm>
              </details>
            )}
          </section>

          {can(actor, "payments.record") && invoice.balance - invoice.awaiting > 0 && (
            <section className={styles.card} aria-label="Record payment">
              <h2 className={styles.cardTitle}>Record payment</h2>
              <p className={styles.cardText}>
                {data.bank.accountNumber
                  ? `Parents pay by bank transfer to ${data.bank.accountName}, ${data.bank.bankName}, account ${data.bank.accountNumber}.`
                  : "Add the school's bank account in School setup → School profile so parents see where to pay."}{" "}
                Enter the transfer the parent reports. It counts once the Accountant or the Director confirms it.
              </p>
              <ActionForm action={recordPaymentAction} submitLabel="Record payment">
                <input type="hidden" name="invoiceId" value={invoice.id} />
                <div className={styles.fieldGrid}>
                  <Input label="Bank reference" name="reference" required maxLength={60} helper="From the parent's transfer receipt" />
                  <Input label="Amount (₦)" name="amount" required inputMode="numeric" defaultValue={String(invoice.balance - invoice.awaiting)} />
                  <Input label="Transfer date" name="transferDate" type="date" required max={today} defaultValue={today} />
                </div>
              </ActionForm>
            </section>
          )}

          {(invoice.plan || (allowsPlan && can(actor, "fees.view"))) && (
            <section className={styles.card} aria-label="Instalment plan">
              <h2 className={styles.cardTitle}>Instalment plan</h2>
              {invoice.plan ? (
                <>
                  <p className={styles.cardText}>
                    {planOnSchedule(invoice.plan, paid, today)
                      ? "On schedule: the fee block does not apply while every instalment is paid by its date."
                      : "An instalment was missed, so the plan no longer protects this pupil from the fee block."}
                  </p>
                  <Table
                    caption="Instalments"
                    columns={[
                      { key: "dueOn", header: "Due" },
                      { key: "amount", header: "Amount" },
                    ]}
                    rows={invoice.plan}
                    rowKey={(r) => r.dueOn}
                    render={{ dueOn: (r) => formatDay(r.dueOn), amount: (r) => naira(r.amount) }}
                  />
                </>
              ) : (
                <p className={styles.cardText}>No plan yet. The instalments must add up to the invoice total, {naira(invoice.total)}.</p>
              )}
              {allowsPlan && can(actor, "fees.view") && (
                <details className={feeStyles.details}>
                  <summary>{invoice.plan ? "Replace the plan" : "Approve an instalment plan"}</summary>
                  <ActionForm action={setInstalmentPlanAction} submitLabel="Approve plan">
                    <input type="hidden" name="invoiceId" value={invoice.id} />
                    {[0, 1, 2, 3].map((i) => (
                      <div key={i} className={feeStyles.instalmentRow}>
                        <Input label={`Instalment ${i + 1} due`} name="dueOn" type="date" defaultValue={invoice.plan?.[i]?.dueOn} />
                        <Input label="Amount (₦)" name="amount" inputMode="numeric" defaultValue={invoice.plan?.[i] ? String(invoice.plan[i].amount) : ""} />
                      </div>
                    ))}
                  </ActionForm>
                </details>
              )}
            </section>
          )}

          {can(actor, "fees.view") && data.feeLines.length > 0 && (
            <section className={styles.card} aria-label="Adjustments">
              <h2 className={styles.cardTitle}>Add an adjustment</h2>
              <p className={styles.cardText}>Discounts, scholarships, waivers, credits and late fees are added as new lines with a reason. Lines are never edited.</p>
              <ActionForm action={addAdjustmentAction} submitLabel="Add adjustment" variant="secondary">
                <input type="hidden" name="invoiceId" value={invoice.id} />
                <div className={styles.fieldGrid}>
                  <Select label="Kind" name="type" options={ADJUSTMENT_TYPES.map((t) => ({ value: t.value, label: t.label }))} />
                  <Select label="On fee line" name="lineId" options={data.feeLines.map((l) => ({ value: l.id, label: `${l.name} · ${naira(l.due)}` }))} />
                  <Input label="Amount (₦)" name="amount" required inputMode="numeric" />
                  <Input label="Reason (required)" name="reason" required maxLength={300} />
                </div>
              </ActionForm>
            </section>
          )}
        </div>

        <div className={feeStyles.column}>
          {claim && (
            <ConfirmPanel
              claim={{ ...claim, invoiceId: invoice.id, invoiceNumber: invoice.number, pupilName: invoice.pupilName, className: invoice.className }}
              canConfirm={can(actor, "payments.confirm")}
              back="invoice"
            />
          )}
          <section className={styles.card} aria-label="Payer">
            <h2 className={styles.cardTitle}>Payer</h2>
            {data.payer ? (
              <div className={styles.stack}>
                <strong>{data.payer.name}</strong>
                <span className={styles.muted}>
                  {[data.payer.relationship, data.payer.phone].filter(Boolean).join(" · ")}
                </span>
                {data.payer.email && <span className={styles.muted}>{data.payer.email}</span>}
              </div>
            ) : (
              <p className={styles.muted}>No guardian on the pupil&apos;s family yet.</p>
            )}
          </section>

          <FeeBlockCard data={data} canOverride={can(actor, "fees.override")} />
          <p className={styles.muted}>
            Invoice {invoice.number} · issued {formatDay(invoice.issuedOn)}
            {invoice.payments.length > 0 && ` · last payment recorded ${formatDateTime(invoice.payments[invoice.payments.length - 1].recordedAt)}`}
          </p>
        </div>
      </div>
    </div>
  );
}

type Data = NonNullable<Awaited<ReturnType<typeof getInvoicePage>>>;

function FeeBlockCard({ data, canOverride }: { data: Data; canOverride: boolean }) {
  const { block, invoice, today, overrides } = data;
  const lifted = overrides.find((o) => o.expiresOn === null || today <= o.expiresOn);
  let banner;
  if (invoice.blockingTotal === 0) {
    banner = <AlertBanner tone="info" title="No fee block on this invoice">None of its items count toward the fee block.</AlertBanner>;
  } else if (block.unpaid === 0) {
    banner = <AlertBanner tone="success" title="School fees paid">The fee block does not apply.</AlertBanner>;
  } else if (block.overridden && lifted) {
    banner = (
      <AlertBanner tone="info" title={`Block lifted${lifted.expiresOn ? ` until ${formatDay(lifted.expiresOn)}` : ""}`}>
        {lifted.reason} · {lifted.createdByName}
      </AlertBanner>
    );
  } else if (block.planOnSchedule) {
    banner = <AlertBanner tone="info" title="Instalments on schedule">The fee block does not apply while each instalment is paid on time.</AlertBanner>;
  } else if (block.blocks) {
    banner = (
      <AlertBanner tone="danger" title={`Fee block on since ${formatDay(block.startsOn)}`}>
        {naira(block.unpaid)} of school fees unpaid. Parents cannot see this pupil&apos;s results until it is paid and confirmed.
      </AlertBanner>
    );
  } else {
    banner = (
      <AlertBanner tone="warning" title={`Fee block applies from ${formatDay(block.startsOn)}`}>
        Unless {naira(block.unpaid)} of school fees is paid, parents will not see this pupil&apos;s results from then.
      </AlertBanner>
    );
  }
  const canLift = canOverride && block.unpaid > 0 && !block.overridden;
  return (
    <section className={styles.stack} aria-label="Fee block">
      {banner}
      {canLift && (
        <details className={`${styles.card} ${feeStyles.details}`}>
          <summary>Lift the fee block for {invoice.pupilName}</summary>
          <ActionForm action={overrideFeeBlockAction} submitLabel="Lift the block">
            <input type="hidden" name="invoiceId" value={invoice.id} />
            <input type="hidden" name="pupilId" value={invoice.pupilId} />
            <Input label="Reason (required)" name="reason" required maxLength={300} helper="Kept in the audit log with your name" />
            <Input label="Last day (optional)" name="expiresOn" type="date" min={today} helper="Leave empty for no end date" />
          </ActionForm>
        </details>
      )}
    </section>
  );
}
