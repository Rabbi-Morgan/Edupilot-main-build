// /console/audit — Figma P05 Platform audit (2072:669), phone P05.m (2072:1128). Every owner action,
// sign-in and support session; nobody can change an entry (a database trigger refuses it).
import type { Metadata } from "next";
import { AlertBanner } from "@/components/AlertBanner/AlertBanner";
import { ButtonLink } from "@/components/Button/ButtonLink";
import { FilterChips } from "@/components/FilterChips/FilterChips";
import { PageHeader } from "@/components/PageHeader/PageHeader";
import { StatusChip, type ChipTone } from "@/components/StatusChip/StatusChip";
import { AUDIT_DAYS, AUDIT_KINDS, listPlatformAudit, type AuditResult } from "@/features/platform/audit-log";
import { requireOwner } from "@/features/platform/session";
import styles from "@/features/platform/ui/console.module.css";
import { formatWhen } from "@/lib/format";

export const metadata: Metadata = { title: "Platform audit · Platform Console" };
export const dynamic = "force-dynamic";

const TONE: Record<AuditResult, ChipTone> = { OK: "success", Blocked: "danger", Waiting: "warning", Granted: "info", Declined: "neutral" };

export default async function PlatformAuditPage({ searchParams }: PageProps<"/console/audit">) {
  const owner = await requireOwner();
  const params = await searchParams;
  const kind = AUDIT_KINDS.find((k) => k.key === params.kind)?.key ?? "all";
  const now = new Date();
  const rows = await listPlatformAudit(owner, { kind, since: new Date(now.getTime() - AUDIT_DAYS * 86_400_000) });
  return (
    <div className={styles.page}>
      <PageHeader
        title="Platform audit"
        subtitle="Every Owner action and every support session. Entries cannot be edited or deleted."
        actions={owner.role === "owner" ? <ButtonLink href="/console/audit/export" variant="secondary">Export log</ButtonLink> : undefined}
      />
      <FilterChips label="Show" items={AUDIT_KINDS.map((k) => ({ label: k.label, href: k.key === "all" ? "/console/audit" : `/console/audit?kind=${k.key}`, active: k.key === kind }))} />
      <AlertBanner title="Read-only record">Entries are written by the system. Not even the Owner can change them.</AlertBanner>
      <div className={`${styles.card} ${styles.tableWrap}`}>
        <table className={styles.table}>
          <thead>
            <tr>
              <th scope="col">Time</th>
              <th scope="col">Actor</th>
              <th scope="col">Action</th>
              <th scope="col">School</th>
              <th scope="col">Result</th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 && <tr><td colSpan={5} className={styles.empty}>Nothing in the last {AUDIT_DAYS} days.</td></tr>}
            {rows.map((r) => (
              <tr key={r.id}>
                <td>{formatWhen(r.at, now)}</td>
                <td>
                  <div>{r.role}</div>
                  <div className={styles.muted}>{r.actor}</div>
                </td>
                <td className={styles.strong}>{r.summary}</td>
                <td className={r.school === "Platform" ? styles.muted : undefined}>{r.school}</td>
                <td><StatusChip tone={TONE[r.result]}>{r.result}</StatusChip></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className={styles.muted}>Showing the last {AUDIT_DAYS} days. Older entries are kept and can be exported.</p>
    </div>
  );
}
