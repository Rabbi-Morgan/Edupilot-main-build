// /console/licences/[schoolId] — one school's licence: the next period, Send invoice, Record
// payment, and its invoices. No frame of its own in Figma P02 (row actions only: DESIGN-GAPS).
import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ActionForm } from "@/components/ActionForm/ActionForm";
import { AlertBanner } from "@/components/AlertBanner/AlertBanner";
import { Input } from "@/components/Input/Input";
import { PageHeader } from "@/components/PageHeader/PageHeader";
import { StatusChip } from "@/components/StatusChip/StatusChip";
import { naira } from "@/features/fees/money";
import { getLicence } from "@/features/platform/licences";
import { recordPaymentAction, sendInvoiceAction } from "@/features/platform/ops-actions";
import { requireOwner } from "@/features/platform/session";
import styles from "@/features/platform/ui/console.module.css";
import { formatDay, formatWhen } from "@/lib/format";
import { InputError } from "@/lib/input-error";

export const metadata: Metadata = { title: "Licence · Platform Console" };
export const dynamic = "force-dynamic";

export default async function LicencePage({ params }: PageProps<"/console/licences/[schoolId]">) {
  const owner = await requireOwner();
  const { schoolId } = await params;
  const data = await getLicence(owner, schoolId).catch((e) => {
    if (e instanceof InputError) notFound();
    throw e;
  });
  const { licence, next } = data;
  const today = new Date().toISOString().slice(0, 10);
  return (
    <div className={styles.page}>
      <PageHeader title={data.school.name} subtitle={`${licence.kind === "one_time" ? "One-time licence with yearly maintenance" : "Annual licence"} · started ${formatDay(licence.startsOn)}`}>
        <Link className={styles.link} href="/console/licences">← Licences</Link>
      </PageHeader>
      <div className={styles.split}>
        <section className={`${styles.card} ${styles.cardBody}`} aria-labelledby="licence-title">
          <h2 id="licence-title" className={styles.cardTitle}>Licence</h2>
          <dl className={styles.summary}>
            <dt>Status</dt>
            <dd><StatusChip tone={data.state === "overdue" ? "danger" : data.state === "due" ? "warning" : data.state === "invoice_sent" ? "info" : data.state === "active" ? "success" : "neutral"}>{data.stateLabel}</StatusChip></dd>
            <dt>Licence fee</dt>
            <dd>{naira(licence.licenceFee)}</dd>
            {licence.kind === "one_time" && (
              <>
                <dt>Maintenance a year</dt>
                <dd>{naira(licence.maintenanceFee)}</dd>
              </>
            )}
            <dt>Year one ends</dt>
            <dd>{formatDay(licence.yearOneEndsOn)}</dd>
            <dt>Renews</dt>
            <dd>{licence.renewsOn ? formatDay(licence.renewsOn) : "—"}</dd>
            <dt>Last paid</dt>
            <dd>{licence.paidOn ? formatDay(licence.paidOn) : "Not yet"}</dd>
            <dt>Reminder sent</dt>
            <dd>{licence.renewalReminderFor ? `For ${formatDay(licence.renewalReminderFor)}` : "Not yet (60 days before)"}</dd>
            <dt>Invoices go to</dt>
            <dd>{data.admins.length ? data.admins.join(", ") : "No Administrator yet"}</dd>
          </dl>
        </section>
        <section className={`${styles.card} ${styles.cardBody}`} aria-labelledby="next-title">
          <h2 id="next-title" className={styles.cardTitle}>Next payment</h2>
          <p className={styles.itemLine}>
            {next.first ? "First period" : "Renewal"}: {formatDay(next.from)} to {formatDay(next.to)}
          </p>
          {data.canEdit ? (
            <>
              <ActionForm action={sendInvoiceAction} submitLabel="Send invoice" pendingLabel="Sending…">
                <input type="hidden" name="schoolId" value={schoolId} />
                <Input label="Amount (₦)" name="amount" inputMode="numeric" defaultValue={String(next.amount)} required />
              </ActionForm>
              <ActionForm action={recordPaymentAction} submitLabel="Record payment" variant="secondary">
                <input type="hidden" name="schoolId" value={schoolId} />
                <Input label="Paid on" name="paidOn" placeholder="DD/MM/YYYY" defaultValue={formatDay(today)} required helper="The renewal date moves on a year." />
              </ActionForm>
            </>
          ) : (
            <AlertBanner title="View only">Your Support account can see licences but not send invoices or record payments.</AlertBanner>
          )}
        </section>
      </div>
      <section className={`${styles.card} ${styles.cardBody}`} aria-labelledby="invoices-title">
        <h2 id="invoices-title" className={styles.cardTitle}>Invoices</h2>
        {data.invoices.length === 0 ? (
          <p className={styles.itemLine}>No licence invoices yet.</p>
        ) : (
          <table className={styles.table}>
            <thead>
              <tr>
                <th scope="col">Invoice</th>
                <th scope="col">Period</th>
                <th scope="col">Amount</th>
                <th scope="col">Sent</th>
                <th scope="col">Paid</th>
              </tr>
            </thead>
            <tbody>
              {data.invoices.map((i) => (
                <tr key={i.id}>
                  <td><Link className={styles.link} href={`/console/invoice/${i.id}`}>{i.number}</Link></td>
                  <td>{formatDay(i.periodFrom)} – {formatDay(i.periodTo)}</td>
                  <td className={styles.number}>{naira(i.amount)}</td>
                  <td>{i.sentAt ? formatWhen(i.sentAt) : "—"}</td>
                  <td>{i.paidOn ? formatDay(i.paidOn) : "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </div>
  );
}
