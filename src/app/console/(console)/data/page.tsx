// /console/data — Figma P06 Data export and erasure (2072:867), "Export requests". A school owns
// its data; exports are free. The tick makes each workbook; it is kept 7 days.
import Link from "next/link";
import type { Metadata } from "next";
import { ActionForm } from "@/components/ActionForm/ActionForm";
import { PageHeader } from "@/components/PageHeader/PageHeader";
import { Select } from "@/components/Select/Select";
import { StatusChip, type ChipTone } from "@/components/StatusChip/StatusChip";
import { EXPORT_SCOPES, scopeLabel } from "@/features/platform/export-rules";
import { listExports, type ExportState } from "@/features/platform/exports";
import { requestExportAction } from "@/features/platform/ops-actions";
import { requireOwner } from "@/features/platform/session";
import { listSchoolChoices } from "@/features/platform/support";
import styles from "@/features/platform/ui/console.module.css";
import { formatWhen } from "@/lib/format";
import { DataTabs } from "./DataTabs";

export const metadata: Metadata = { title: "Data export · Platform Console" };
export const dynamic = "force-dynamic";

const STATE: Record<ExportState, { label: string; tone: ChipTone }> = {
  preparing: { label: "Preparing", tone: "info" },
  ready: { label: "Ready", tone: "success" },
  failed: { label: "Failed", tone: "danger" },
  expired: { label: "Expired", tone: "neutral" },
};

const size = (bytes: number | null) => (bytes == null ? "" : bytes > 1_048_576 ? `${(bytes / 1_048_576).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`);

export default async function DataExportPage() {
  const owner = await requireOwner();
  const canEdit = owner.role === "owner";
  const now = new Date();
  const [exports, schools] = await Promise.all([listExports(owner, now), listSchoolChoices(owner)]);
  return (
    <div className={styles.page}>
      <PageHeader title="Data export and erasure" subtitle="A school owns its data. Exports are free. Erasure is final and follows set steps.">
        <DataTabs active="exports" />
      </PageHeader>
      <div className={styles.split}>
        <section className={`${styles.card} ${styles.tableWrap}`} aria-label="Export requests">
          <table className={styles.table}>
            <thead>
              <tr>
                <th scope="col">School</th>
                <th scope="col">Scope</th>
                <th scope="col">Requested</th>
                <th scope="col">Status</th>
                <th scope="col" aria-label="Download" />
              </tr>
            </thead>
            <tbody>
              {exports.length === 0 && <tr><td colSpan={5} className={styles.empty}>No exports yet.</td></tr>}
              {exports.map((e) => (
                <tr key={e.id}>
                  <td className={styles.strong}>{e.school}</td>
                  <td>
                    {e.isFinal ? "Final export (erasure)" : scopeLabel(e.scope)}
                    {e.rowCount != null && <div className={styles.muted}>{e.rowCount.toLocaleString("en-NG")} rows · {size(e.sizeBytes)}</div>}
                  </td>
                  <td>{formatWhen(e.requestedAt, now)}</td>
                  <td>
                    <StatusChip tone={STATE[e.state].tone}>{STATE[e.state].label}</StatusChip>
                    {e.state === "failed" && e.error && <div className={styles.muted}>{e.error}</div>}
                  </td>
                  <td>
                    {e.state === "ready" && canEdit && <a className={styles.link} href={`/console/data/exports/${e.id}`}>Download</a>}
                    {e.state === "preparing" && <span className={styles.muted}>A few minutes</span>}
                    {(e.state === "expired" || e.state === "failed") && canEdit && (
                      <ActionForm action={requestExportAction} submitLabel="Request again" variant="secondary">
                        <input type="hidden" name="schoolId" value={e.schoolId} />
                        <input type="hidden" name="scope" value={e.scope} />
                      </ActionForm>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
        {canEdit && (
          <section className={`${styles.card} ${styles.cardBody} ${styles.side}`} aria-labelledby="new-export-title">
            <h2 id="new-export-title" className={styles.cardTitle}>New export</h2>
            <p className={styles.muted}>An Excel workbook, one sheet per table. Passwords, sign-in links and photos are left out. Kept 7 days.</p>
            <ActionForm action={requestExportAction} submitLabel="New export" pendingLabel="Asking…">
              <Select label="School" name="schoolId" placeholder="Choose a school" options={schools.map((s) => ({ value: s.id, label: s.name }))} required />
              <Select label="Scope" name="scope" options={EXPORT_SCOPES.map((s) => ({ value: s.key, label: s.label }))} />
            </ActionForm>
          </section>
        )}
      </div>
      <p className={styles.muted}>
        Erasing a school? <Link className={styles.link} href="/console/data/erasure">Erasure requests</Link>
      </p>
    </div>
  );
}
