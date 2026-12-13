// /console/schools — Figma P01 Schools and onboarding (2032:2), phone P01.m1 (2071:686).
// ?status=onboarding or ?status=suspended filters the list (sidebar sub-items).
// Licence, Renews and the support / renewal stat cards wait for P02 and P03 (DESIGN-GAPS).
import type { Metadata } from "next";
import Link from "next/link";
import { AlertBanner } from "@/components/AlertBanner/AlertBanner";
import { ButtonLink } from "@/components/Button/ButtonLink";
import { PageHeader } from "@/components/PageHeader/PageHeader";
import { StatCard } from "@/components/StatCard/StatCard";
import { StatusChip } from "@/components/StatusChip/StatusChip";
import type { SchoolStatus } from "@/db/schema";
import { formatDay } from "@/lib/format";
import { listSchools, schoolTotals } from "@/features/platform/schools";
import { requireOwner } from "@/features/platform/session";
import styles from "@/features/platform/ui/console.module.css";
import { SCHOOL_STATUS } from "@/features/platform/ui/status";

export const metadata: Metadata = { title: "Schools · Platform Console" };

const FILTERS: SchoolStatus[] = ["onboarding", "suspended", "active"];

export default async function ConsoleSchoolsPage({ searchParams }: PageProps<"/console/schools">) {
  const owner = await requireOwner();
  const { status } = await searchParams;
  const filter = FILTERS.find((f) => f === status);
  const all = await listSchools(owner);
  const totals = schoolTotals(all);
  const rows = filter ? all.filter((s) => s.status === filter) : all;
  const nf = new Intl.NumberFormat("en-GB");

  return (
    <div className={styles.page}>
      <PageHeader
        title={filter ? `${SCHOOL_STATUS[filter].label} schools` : "Schools"}
        subtitle="Every school on the platform. School records stay hidden here."
        actions={<ButtonLink href="/console/schools/new" className={styles.hideOnPhone}>Add school</ButtonLink>}
      />
      <div className={styles.hideOnPhone}>
        <AlertBanner title="Support access is off for every school">
          The console shows each school&apos;s name, status and counts, never its pupils, results or fees.
        </AlertBanner>
      </div>

      <div className={styles.stats}>
        <StatCard label="Active schools" value={nf.format(totals.active)} delta={`${totals.onboarding} onboarding`} />
        <StatCard label="Pupils on platform" value={nf.format(totals.pupils)} delta="Across all schools" />
        <StatCard label="Onboarding" value={nf.format(totals.onboarding)} delta="Waiting for their Administrator" deltaTone="neutral" />
        <StatCard label="Suspended" value={nf.format(totals.suspended)} delta={totals.suspended ? "Cannot sign in" : "None"} deltaTone={totals.suspended ? "danger" : "neutral"} />
      </div>

      <div className={`${styles.card} ${styles.tableWrap} ${styles.desktopOnly}`}>
        <table className={styles.table}>
          <caption className="visually-hidden">Schools</caption>
          <thead>
            <tr>
              <th scope="col">School</th>
              <th scope="col">Web address</th>
              <th scope="col">Status</th>
              <th scope="col">Added</th>
              <th scope="col" className={styles.number}>Pupils</th>
              <th scope="col"><span className="visually-hidden">Actions</span></th>
            </tr>
          </thead>
          <tbody>
            {rows.map((s) => (
              <tr key={s.id}>
                <td className={styles.strong}>{s.name}</td>
                <td className={styles.mono}>{s.slug}</td>
                <td><StatusChip tone={SCHOOL_STATUS[s.status].tone}>{SCHOOL_STATUS[s.status].label}</StatusChip></td>
                <td>{formatDay(s.createdAt.toISOString().slice(0, 10))}</td>
                <td className={styles.number}>{nf.format(s.pupils)}</td>
                <td className={styles.number}>
                  <ButtonLink href={`/console/schools/${s.id}`} variant="secondary" size="sm">Open</ButtonLink>
                </td>
              </tr>
            ))}
            {rows.length === 0 && (
              <tr>
                <td colSpan={6} className={styles.empty}>No schools here.</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <div className={styles.cards}>
        {rows.map((s) => (
          <Link key={s.id} href={`/console/schools/${s.id}`} className={styles.itemCard}>
            <div className={styles.itemTop}>
              <span className={styles.itemTitle}>{s.name}</span>
              <StatusChip tone={SCHOOL_STATUS[s.status].tone}>{SCHOOL_STATUS[s.status].label}</StatusChip>
            </div>
            <span className={styles.itemLine}>{nf.format(s.pupils)} pupils · {s.slug}</span>
            <span className={styles.muted}>Added {formatDay(s.createdAt.toISOString().slice(0, 10))}</span>
          </Link>
        ))}
        {rows.length === 0 && <p className={styles.empty}>No schools here.</p>}
        <ButtonLink href="/console/schools/new">Add school</ButtonLink>
      </div>
    </div>
  );
}
