// /console/support/[grantId] — the read-only page an open grant allows (S24: pupils list,
// attendance today or fees list). Opening it records a view the school's Administrator can see;
// once the grant has ended, the page refuses.
import Link from "next/link";
import type { Metadata } from "next";
import { AlertBanner } from "@/components/AlertBanner/AlertBanner";
import { PageHeader } from "@/components/PageHeader/PageHeader";
import { naira } from "@/features/fees/money";
import { requireOwner } from "@/features/platform/session";
import { viewSupport } from "@/features/platform/support";
import { scopeLabel, timeLeft } from "@/features/platform/support-rules";
import styles from "@/features/platform/ui/console.module.css";
import { formatDay } from "@/lib/format";
import { InputError } from "@/lib/input-error";

export const metadata: Metadata = { title: "Support view · Platform Console", robots: { index: false } };
export const dynamic = "force-dynamic";

export default async function SupportViewPage({ params }: PageProps<"/console/support/[grantId]">) {
  const owner = await requireOwner();
  const { grantId } = await params;
  const now = new Date();
  let view;
  try {
    view = await viewSupport(owner, grantId, now);
  } catch (error) {
    if (!(error instanceof InputError)) throw error;
    return (
      <div className={styles.page}>
        <PageHeader title="Support access">
          <Link className={styles.link} href="/console/support">← Support access</Link>
        </PageHeader>
        <AlertBanner tone="warning" title="Not open">{error.message}</AlertBanner>
      </div>
    );
  }
  const { grant, page } = view;
  return (
    <div className={styles.page}>
      <PageHeader title={`${grant.school}: ${scopeLabel(grant.scope).replace("Read-only: ", "")}`} subtitle={`Read only. Ends ${timeLeft(grant.endsAt!, now).toLowerCase()}. This view is recorded.`}>
        <Link className={styles.link} href="/console/support">← Support access</Link>
      </PageHeader>
      <div className={`${styles.card} ${styles.tableWrap}`}>
        {page.scope === "pupils" && (
          <table className={styles.table}>
            <thead><tr><th scope="col">Pupil</th><th scope="col">School ID</th><th scope="col">Class</th><th scope="col">Status</th></tr></thead>
            <tbody>
              {page.rows.map((r) => (
                <tr key={r.schoolId}><td>{r.name}</td><td className={styles.mono}>{r.schoolId}</td><td>{r.className || "—"}</td><td>{r.status}</td></tr>
              ))}
            </tbody>
          </table>
        )}
        {page.scope === "attendance" && (
          <table className={styles.table}>
            <caption className={styles.muted}>{formatDay(page.day)}</caption>
            <thead><tr><th scope="col">Class</th><th scope="col">Marked</th><th scope="col">Present</th><th scope="col">Absent</th></tr></thead>
            <tbody>
              {page.rows.length === 0 && <tr><td colSpan={4} className={styles.empty}>No attendance marked today.</td></tr>}
              {page.rows.map((r) => (
                <tr key={r.className}><td>{r.className}</td><td className={styles.number}>{r.marked}</td><td className={styles.number}>{r.present}</td><td className={styles.number}>{r.absent}</td></tr>
              ))}
            </tbody>
          </table>
        )}
        {page.scope === "fees" && (
          <table className={styles.table}>
            <thead><tr><th scope="col">Invoice</th><th scope="col">Pupil</th><th scope="col">Due</th><th scope="col">Total</th><th scope="col">Paid</th></tr></thead>
            <tbody>
              {page.rows.length === 0 && <tr><td colSpan={5} className={styles.empty}>No invoices.</td></tr>}
              {page.rows.map((r) => (
                <tr key={r.number}><td className={styles.mono}>{r.number}</td><td>{r.pupil}</td><td>{formatDay(r.dueOn)}</td><td className={styles.number}>{naira(r.total)}</td><td className={styles.number}>{naira(r.paid)}</td></tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
