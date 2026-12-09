// "Confirm payment" panel (Figma A08 right column): the claim's details, then Confirm or
// Reject for the Accountant and the Director. Others see the lock note only.
// Figma also shows an uploaded transfer proof; uploads are later work (docs/BACKLOG.md).
import Link from "next/link";
import { Icon } from "@/components/Icon/Icon";
import { Input } from "@/components/Input/Input";
import { StatusChip } from "@/components/StatusChip/StatusChip";
import styles from "@/features/pupils/ui/people.module.css";
import { formatDateTime, formatDay } from "@/lib/format";
import { confirmPaymentAction, rejectPaymentAction } from "../actions";
import type { ClaimRow } from "../invoices";
import { naira } from "../money";
import { ActionForm } from "@/components/ActionForm/ActionForm";
import feeStyles from "./fees.module.css";

export function ConfirmPanel({ claim, canConfirm, back }: { claim: ClaimRow; canConfirm: boolean; back: "overview" | "invoice" }) {
  return (
    <section className={styles.card} aria-label="Confirm payment">
      <div className={feeStyles.cardHead}>
        <h2 className={styles.cardTitle}>Confirm payment</h2>
        <StatusChip tone="info">Awaiting</StatusChip>
      </div>
      <dl className={feeStyles.panelRows}>
        <dt>Pupil</dt>
        <dd>
          {claim.pupilName} · {claim.className}
        </dd>
        <dt>Invoice</dt>
        <dd>
          <Link className={feeStyles.link} href={`/fees/invoices/${claim.invoiceId}`}>
            {claim.invoiceNumber}
          </Link>
        </dd>
        <dt>Amount</dt>
        <dd>{naira(claim.claimedAmount)}</dd>
        <dt>Method</dt>
        <dd>Bank transfer</dd>
        <dt>Reference</dt>
        <dd>{claim.reference}</dd>
        <dt>Transfer date</dt>
        <dd>{formatDay(claim.transferDate)}</dd>
        <dt>Recorded</dt>
        <dd>
          {claim.recordedByName} · {formatDateTime(claim.recordedAt)}
        </dd>
      </dl>
      {canConfirm ? (
        <>
          <ActionForm action={confirmPaymentAction} submitLabel="Confirm payment">
            <input type="hidden" name="paymentId" value={claim.id} />
            <input type="hidden" name="invoiceId" value={claim.invoiceId} />
            <input type="hidden" name="back" value={back} />
            <Input label="Amount received (₦)" name="amount" inputMode="numeric" defaultValue={String(claim.claimedAmount)} helper="What reached the bank. Only this amount changes the balance." />
          </ActionForm>
          <details className={feeStyles.details}>
            <summary>Reject this claim</summary>
            <ActionForm action={rejectPaymentAction} submitLabel="Reject" variant="secondary">
              <input type="hidden" name="paymentId" value={claim.id} />
              <input type="hidden" name="invoiceId" value={claim.invoiceId} />
              <input type="hidden" name="back" value={back} />
              <Input label="Reason (required)" name="reason" required maxLength={300} helper="e.g. No transfer with this reference reached the bank" />
            </ActionForm>
          </details>
        </>
      ) : null}
      <p className={feeStyles.lockNote}>
        <Icon name="lock" size={16} />
        Only the Accountant and the Director can confirm payments, and never one they recorded themselves.
      </p>
    </section>
  );
}
