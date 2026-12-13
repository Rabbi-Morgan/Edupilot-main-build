// /console/operations/backups — every backup and restore drill the backup workflow reported
// (Figma P04 "Last backup"; S24). A failure emails the alert recipients.
import type { Metadata } from "next";
import { AlertBanner } from "@/components/AlertBanner/AlertBanner";
import { PageHeader } from "@/components/PageHeader/PageHeader";
import { StatusChip } from "@/components/StatusChip/StatusChip";
import { BACKUP_STALE_HOURS, lastGoodBackup, listBackupRuns } from "@/features/platform/backups";
import { requireOwner } from "@/features/platform/session";
import styles from "@/features/platform/ui/console.module.css";
import { formatWhen } from "@/lib/format";
import { OpsTabs } from "../OpsTabs";

export const metadata: Metadata = { title: "Backups · Platform Console" };
export const dynamic = "force-dynamic";

const KIND = { hourly: "Hourly backup", nightly: "Nightly backup", drill: "Restore drill" } as Record<string, string>;

export default async function BackupsPage() {
  await requireOwner();
  const now = new Date();
  const [runs, last] = await Promise.all([listBackupRuns(), lastGoodBackup()]);
  const stale = runs.length > 0 && (!last || now.getTime() - last.getTime() > BACKUP_STALE_HOURS * 3_600_000);
  return (
    <div className={styles.page}>
      <PageHeader title="Operations" subtitle="Backups and restore drills, as the backup workflow reports them.">
        <OpsTabs active="/console/operations/backups" />
      </PageHeader>
      {runs.length === 0 && (
        <AlertBanner title="No reports yet">
          Add the EDUPILOT_URL and CRON_SECRET secrets to the repository so the backup workflow reports each run here.
        </AlertBanner>
      )}
      {stale && <AlertBanner tone="danger" title={`No good backup for ${BACKUP_STALE_HOURS} hours`}>The last good backup finished {last ? formatWhen(last, now) : "never"}. Check the Backup workflow.</AlertBanner>}
      <div className={`${styles.card} ${styles.tableWrap}`}>
        <table className={styles.table}>
          <thead>
            <tr>
              <th scope="col">Finished</th>
              <th scope="col">Kind</th>
              <th scope="col">Result</th>
              <th scope="col">Detail</th>
            </tr>
          </thead>
          <tbody>
            {runs.map((r) => (
              <tr key={r.id}>
                <td>{formatWhen(r.finishedAt, now)}</td>
                <td>{KIND[r.kind] ?? r.kind}</td>
                <td><StatusChip tone={r.ok ? "success" : "danger"}>{r.ok ? "Good" : "Failed"}</StatusChip></td>
                <td className={styles.muted}>
                  {r.detail.startsWith("https://") ? <a className={styles.link} href={r.detail}>Workflow run</a> : r.detail || "—"}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
