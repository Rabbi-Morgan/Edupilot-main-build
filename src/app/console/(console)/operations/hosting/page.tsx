// /console/operations/hosting — Figma P04 "Hosting and alerts" (S24): hosting bills entered by
// hand, the card's expiry, and who gets alerts. Reminders: 7 days before a bill, 30 days before
// the card expires; each alert is sent once.
import type { Metadata } from "next";
import { ActionForm } from "@/components/ActionForm/ActionForm";
import { AlertBanner } from "@/components/AlertBanner/AlertBanner";
import { Checkbox } from "@/components/Checkbox/Checkbox";
import { Input } from "@/components/Input/Input";
import { PageHeader } from "@/components/PageHeader/PageHeader";
import { StatusChip } from "@/components/StatusChip/StatusChip";
import { getEnv } from "@/config/env";
import { naira } from "@/features/fees/money";
import { readSettings, recentAlerts } from "@/features/platform/alerts";
import { BILL_REMINDER_DAYS, CARD_REMINDER_DAYS, cardExpiryDay, listBills } from "@/features/platform/hosting";
import { daysBetween } from "@/features/platform/licence-rules";
import { addBillAction, billPaidAction, saveAlertsAction, saveCardAction } from "@/features/platform/ops-actions";
import { requireOwner } from "@/features/platform/session";
import styles from "@/features/platform/ui/console.module.css";
import { formatDay, formatWhen } from "@/lib/format";
import { OpsTabs } from "../OpsTabs";

export const metadata: Metadata = { title: "Hosting and alerts · Platform Console" };
export const dynamic = "force-dynamic";

export default async function HostingPage() {
  const owner = await requireOwner();
  const canEdit = owner.role === "owner";
  const now = new Date();
  const today = now.toISOString().slice(0, 10);
  const [bills, settings, alerts] = await Promise.all([listBills(), readSettings(), recentAlerts()]);
  const expiry = cardExpiryDay(settings.cardExpires);
  const cardSoon = expiry && daysBetween(today, expiry) <= CARD_REMINDER_DAYS;
  return (
    <div className={styles.page}>
      <PageHeader title="Operations" subtitle="Hosting bills, the payment card, and who gets alerts.">
        <OpsTabs active="/console/operations/hosting" />
      </PageHeader>
      {cardSoon && <AlertBanner tone="warning" title={`The hosting card expires ${formatDay(expiry)}`}>Update it at each hosting provider before then.</AlertBanner>}
      <div className={styles.split}>
        <section className={`${styles.card} ${styles.tableWrap}`} aria-label="Hosting bills">
          <table className={styles.table}>
            <thead>
              <tr>
                <th scope="col">Provider</th>
                <th scope="col">Amount</th>
                <th scope="col">Due</th>
                <th scope="col">Status</th>
                <th scope="col" aria-label="Actions" />
              </tr>
            </thead>
            <tbody>
              {bills.length === 0 && <tr><td colSpan={5} className={styles.empty}>No hosting bills entered.</td></tr>}
              {bills.map((b) => {
                const left = daysBetween(today, b.dueOn);
                return (
                  <tr key={b.id}>
                    <td className={styles.strong}>{b.provider}</td>
                    <td className={styles.number}>{naira(b.amount)}</td>
                    <td>{formatDay(b.dueOn)}</td>
                    <td>
                      {b.paidOn ? (
                        <StatusChip tone="success">Paid</StatusChip>
                      ) : left < 0 ? (
                        <StatusChip tone="danger">Overdue</StatusChip>
                      ) : left <= BILL_REMINDER_DAYS ? (
                        <StatusChip tone="warning">Due in {left} days</StatusChip>
                      ) : (
                        <StatusChip tone="neutral">Upcoming</StatusChip>
                      )}
                    </td>
                    <td>
                      {canEdit && !b.paidOn && (
                        <ActionForm action={billPaidAction} submitLabel="Mark paid" variant="secondary">
                          <input type="hidden" name="billId" value={b.id} />
                        </ActionForm>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </section>
        {canEdit && (
          <section className={`${styles.card} ${styles.cardBody} ${styles.side}`} aria-labelledby="bill-title">
            <h2 id="bill-title" className={styles.cardTitle}>Add a bill</h2>
            <ActionForm action={addBillAction} submitLabel="Add bill">
              <Input label="Provider" name="provider" placeholder="Vercel" required />
              <Input label="Amount (₦)" name="amount" inputMode="numeric" required />
              <Input label="Due on" name="dueOn" placeholder="DD/MM/YYYY" required />
            </ActionForm>
          </section>
        )}
      </div>
      <div className={styles.split}>
        <section className={`${styles.card} ${styles.cardBody}`} aria-labelledby="card-title">
          <h2 id="card-title" className={styles.cardTitle}>Payment card</h2>
          {canEdit ? (
            <ActionForm action={saveCardAction} submitLabel="Save card">
              <Input label="Card" name="cardLabel" defaultValue={settings.cardLabel} placeholder="Visa ending 4421" helper="A name only. Never the card number." />
              <Input label="Expires (YYYY-MM)" name="cardExpires" defaultValue={settings.cardExpires} placeholder="2027-03" />
            </ActionForm>
          ) : (
            <p className={styles.itemLine}>{settings.cardLabel || "No card entered"}{expiry ? `, expires ${formatDay(expiry)}` : ""}</p>
          )}
        </section>
        <section className={`${styles.card} ${styles.cardBody}`} aria-labelledby="alerts-title">
          <h2 id="alerts-title" className={styles.cardTitle}>Alert settings</h2>
          {canEdit ? (
            <ActionForm action={saveAlertsAction} submitLabel="Save alert settings">
              <Input
                label="Also send alerts to"
                name="alertEmails"
                defaultValue={settings.alertEmails}
                helper={getEnv().ALERT_EMAIL ? "ALERT_EMAIL always gets them too." : "Separate addresses with commas."}
              />
              <Checkbox name="alertBackups" label="Failed or missing backups" defaultChecked={settings.alertBackups} />
              <Checkbox name="alertRenewals" label="Licence renewals (copy of the school's reminder)" defaultChecked={settings.alertRenewals} />
              <Checkbox name="alertHosting" label="Hosting bills and card" defaultChecked={settings.alertHosting} />
              <Input label="Bank details on licence invoices" name="invoiceBankDetails" defaultValue={settings.invoiceBankDetails} placeholder="Bank · account number · account name" />
            </ActionForm>
          ) : (
            <p className={styles.itemLine}>Alerts go to {settings.alertEmails || "ALERT_EMAIL only"}.</p>
          )}
        </section>
      </div>
      <section className={`${styles.card} ${styles.cardBody}`} aria-labelledby="sent-title">
        <h2 id="sent-title" className={styles.cardTitle}>Alerts sent</h2>
        {alerts.length === 0 ? (
          <p className={styles.itemLine}>No alerts sent yet.</p>
        ) : (
          alerts.map((a) => (
            <div key={a.id} className={styles.itemCard}>
              <div className={styles.itemTop}>
                <span className={styles.itemTitle}>{a.message}</span>
                <StatusChip tone={a.kind === "backup" ? "danger" : "warning"}>{a.kind === "backup" ? "Backup" : a.kind === "renewal" ? "Renewal" : "Hosting"}</StatusChip>
              </div>
              <span className={styles.muted}>{formatWhen(a.sentAt, now)}</span>
            </div>
          ))
        )}
      </section>
    </div>
  );
}
