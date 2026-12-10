// /practice/team/codes — Codes and batches (Figma Q10 2084:680, phone Q10.m 2084:899).
// The practice team makes one-use codes for an exam, for a school or a Practice pack, and
// hands them out (owner's choice, S16: no online payment). Revoking a batch stops its codes
// and the mocks they unlocked.
import type { Metadata } from "next";
import { Button } from "@/components/Button/Button";
import { PageHeader } from "@/components/PageHeader/PageHeader";
import { StatCard } from "@/components/StatCard/StatCard";
import { StatusChip } from "@/components/StatusChip/StatusChip";
import { Table } from "@/components/Table/Table";
import { listFormats } from "@/features/practice/catalogue";
import { listBatches, type BatchRow } from "@/features/practice/codes";
import { revokeBatchAction } from "@/features/practice/mock-actions";
import { percentOf } from "@/features/practice/mock-rules";
import { listSchoolLinks } from "@/features/practice/school-link";
import { requireEditor } from "@/features/practice/session";
import { BatchForm } from "@/features/practice/ui/BatchForm";
import styles from "@/features/practice/ui/practice.module.css";
import { formatDay } from "@/lib/format";

export const metadata: Metadata = { title: "Codes and batches · Edupilot Practice" };

const STATUS = { active: { tone: "success", label: "Active" }, expired: { tone: "neutral", label: "Expired" }, revoked: { tone: "neutral", label: "Revoked" } } as const;

export default async function CodesPage() {
  const user = await requireEditor();
  const [{ batches, stats }, formats, schools] = await Promise.all([listBatches(user), listFormats(), listSchoolLinks(user)]);
  return (
    <div className={styles.page}>
      <PageHeader title="Codes and batches" subtitle="Codes unlock mock exams for a pupil. A batch belongs to a school or to a Practice pack." />
      <div className={styles.tiles}>
        <StatCard label="Codes issued" value={stats.issued.toLocaleString("en-GB")} delta="All batches" deltaTone="neutral" />
        <StatCard label="Redeemed" value={stats.redeemed.toLocaleString("en-GB")} delta={`${percentOf(stats.redeemed, stats.issued)}%`} />
        <StatCard label="Unused" value={stats.unused.toLocaleString("en-GB")} delta="Waiting for pupils" deltaTone="neutral" />
        <StatCard label="Expiring in 30 days" value={stats.expiringSoon.toLocaleString("en-GB")} delta="Unused codes" deltaTone="neutral" />
      </div>
      <div className={styles.builder}>
        <Table<BatchRow, "actions">
          caption="Batches"
          columns={[
            { key: "name", header: "Batch" },
            { key: "forName", header: "For" },
            { key: "codes", header: "Codes", width: 80, align: "right" },
            { key: "redeemed", header: "Redeemed", width: 100, align: "right" },
            { key: "validUntil", header: "Valid until", width: 120 },
            { key: "status", header: "Status", width: 100 },
            { key: "actions", header: "", width: 100 },
          ]}
          rows={batches}
          rowKey={(b) => b.id}
          empty="No batches yet."
          render={{
            name: (b) => <span className={styles.stemCell}>{b.name}</span>,
            forName: (b) => `${b.forName} · ${b.examName}`,
            validUntil: (b) => formatDay(b.validUntil),
            status: (b) => <StatusChip tone={STATUS[b.status].tone}>{STATUS[b.status].label}</StatusChip>,
            actions: (b) =>
              b.status === "active" ? (
                <form action={revokeBatchAction}>
                  <input type="hidden" name="id" value={b.id} />
                  <Button type="submit" size="sm" variant="secondary">Revoke</Button>
                </form>
              ) : null,
          }}
        />
        <section className={styles.card}>
          <h2 className={styles.cardTitle}>New batch</h2>
          <BatchForm formats={formats.map((f) => ({ value: f.id, label: f.name }))} schools={schools.map((s) => ({ value: s.schoolId, label: s.name }))} />
        </section>
      </div>
    </div>
  );
}
