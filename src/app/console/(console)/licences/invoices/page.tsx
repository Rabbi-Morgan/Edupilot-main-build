// /console/licences/invoices — every licence invoice, newest first (Figma P02 "Invoices" link).
import Link from "next/link";
import type { Metadata } from "next";
import { PageHeader } from "@/components/PageHeader/PageHeader";
import { StatusChip } from "@/components/StatusChip/StatusChip";
import { naira } from "@/features/fees/money";
import { listInvoices } from "@/features/platform/licences";
import { requireOwner } from "@/features/platform/session";
import styles from "@/features/platform/ui/console.module.css";
import { formatDay } from "@/lib/format";

export const metadata: Metadata = { title: "Licence invoices · Platform Console" };
export const dynamic = "force-dynamic";

export default async function LicenceInvoicesPage() {
  const owner = await requireOwner();
  const rows = await listInvoices(owner);
  return (
    <div className={styles.page}>
      <PageHeader title="Licence invoices" subtitle="Every licence invoice sent to a school.">
        <Link className={styles.link} href="/console/licences">← Licences</Link>
      </PageHeader>
      <div className={`${styles.card} ${styles.tableWrap}`}>
        <table className={styles.table}>
          <thead>
            <tr>
              <th scope="col">Invoice</th>
              <th scope="col">School</th>
              <th scope="col">Period</th>
              <th scope="col">Amount</th>
              <th scope="col">Status</th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 && <tr><td colSpan={5} className={styles.empty}>No invoices yet.</td></tr>}
            {rows.map(({ invoice: i, school }) => (
              <tr key={i.id}>
                <td><Link className={styles.link} href={`/console/invoice/${i.id}`}>{i.number}</Link></td>
                <td>{school}</td>
                <td>{formatDay(i.periodFrom)} – {formatDay(i.periodTo)}</td>
                <td className={styles.number}>{naira(i.amount)}</td>
                <td>{i.paidOn ? <StatusChip tone="success">Paid {formatDay(i.paidOn)}</StatusChip> : <StatusChip tone="info">Sent</StatusChip>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
