// /console/licences — Figma P02 Licences and renewals (2072:...), phone P02.m. Tiles, an overdue
// banner, filter chips and the table. Amounts are the owner's per school (the plan sets none).
import Link from "next/link";
import type { Metadata } from "next";
import { AlertBanner } from "@/components/AlertBanner/AlertBanner";
import { ButtonLink } from "@/components/Button/ButtonLink";
import { FilterChips } from "@/components/FilterChips/FilterChips";
import { PageHeader } from "@/components/PageHeader/PageHeader";
import { StatCard } from "@/components/StatCard/StatCard";
import { StatusChip, type ChipTone } from "@/components/StatusChip/StatusChip";
import { naira, nairaShort } from "@/features/fees/money";
import type { LicenceState } from "@/features/platform/licence-rules";
import { licenceTotals, listLicences } from "@/features/platform/licences";
import { requireOwner } from "@/features/platform/session";
import styles from "@/features/platform/ui/console.module.css";
import { formatDay } from "@/lib/format";

export const metadata: Metadata = { title: "Licences · Platform Console" };
export const dynamic = "force-dynamic";

const STATE_TONE: Record<LicenceState, ChipTone> = { active: "success", due: "warning", invoice_sent: "info", overdue: "danger", onboarding: "neutral" };

const FILTERS = [
  { key: "all", label: "All" },
  { key: "due", label: "Due in 60 days" },
  { key: "overdue", label: "Overdue" },
  { key: "onboarding", label: "Onboarding" },
] as const;

export default async function LicencesPage({ searchParams }: PageProps<"/console/licences">) {
  const owner = await requireOwner();
  const params = await searchParams;
  const filter = FILTERS.find((f) => f.key === params.show)?.key ?? "all";
  const all = await listLicences(owner);
  const totals = licenceTotals(all);
  const rows = all.filter((r) =>
    filter === "all" ? true : filter === "due" ? r.state === "due" || r.state === "invoice_sent" : filter === "overdue" ? r.state === "overdue" : r.status === "onboarding",
  );
  const overdue = all.filter((r) => r.state === "overdue");
  return (
    <div className={styles.page}>
      <PageHeader
        title="Licences and renewals"
        subtitle="Renewal dates, invoices and payments for every school."
        actions={<ButtonLink href="/console/licences/export" variant="secondary" icon="download">Export list</ButtonLink>}
      />
      <div className={styles.stats}>
        <StatCard label="Active licences" value={String(totals.active)} delta={`${totals.onboarding} onboarding`} deltaTone="neutral" />
        <StatCard label="Due in 60 days" value={String(totals.dueSoon)} delta="Reminders go by email" deltaTone={totals.dueSoon ? "danger" : "success"} />
        <StatCard label="Overdue" value={String(totals.overdue)} delta={totals.overdue ? "Need a call" : "None"} deltaTone={totals.overdue ? "danger" : "success"} />
        <StatCard label="Renewals this year" value={nairaShort(totals.dueThisYear)} delta={`${totals.dueThisYearSchools} schools`} deltaTone="neutral" />
      </div>
      {overdue.length > 0 && (
        <AlertBanner tone="danger" title={`${overdue.length} ${overdue.length === 1 ? "school is" : "schools are"} past the renewal date`}>
          {overdue.map((r) => r.name).join(", ")}. Send an invoice or record the payment.
        </AlertBanner>
      )}
      <FilterChips
        label="Show"
        items={FILTERS.map((f) => ({ label: f.label, href: f.key === "all" ? "/console/licences" : `/console/licences?show=${f.key}`, active: f.key === filter }))}
      />
      <div className={`${styles.card} ${styles.tableWrap}`}>
        <table className={styles.table}>
          <thead>
            <tr>
              <th scope="col">School</th>
              <th scope="col">Licence</th>
              <th scope="col">Renews</th>
              <th scope="col">Amount</th>
              <th scope="col">Status</th>
              <th scope="col" aria-label="Open" />
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 && (
              <tr><td colSpan={6} className={styles.empty}>No schools here.</td></tr>
            )}
            {rows.map((r) => (
              <tr key={r.schoolId}>
                <td>
                  <div className={styles.strong}>{r.name}</div>
                  <div className={styles.muted}>{r.pupils.toLocaleString("en-NG")} pupils</div>
                </td>
                <td>{r.kind === "one_time" ? "One-time + maintenance" : "Annual"}</td>
                <td>{r.renewsOn ? formatDay(r.renewsOn) : "—"}</td>
                <td className={styles.number}>{naira(r.amount)}</td>
                <td><StatusChip tone={STATE_TONE[r.state]}>{r.stateLabel}</StatusChip></td>
                <td><Link className={styles.link} href={`/console/licences/${r.schoolId}`}>Open</Link></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className={styles.muted}>
        <Link className={styles.link} href="/console/licences/invoices">All licence invoices</Link>
      </p>
    </div>
  );
}
