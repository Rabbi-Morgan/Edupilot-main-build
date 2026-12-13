// /console/data/erasure — Figma P06 "Erasure requests": the warning, the four steps, the list, and
// step 1 (record the Director's written request with the signed letter).
import Link from "next/link";
import type { Metadata } from "next";
import { ActionForm } from "@/components/ActionForm/ActionForm";
import { AlertBanner } from "@/components/AlertBanner/AlertBanner";
import { Input } from "@/components/Input/Input";
import { PageHeader } from "@/components/PageHeader/PageHeader";
import { Select } from "@/components/Select/Select";
import { StatusChip } from "@/components/StatusChip/StatusChip";
import { listErasures } from "@/features/platform/erasure";
import { erasureStage, HOLD_DAYS } from "@/features/platform/erasure-rules";
import { startErasureAction } from "@/features/platform/ops-actions";
import { requireOwner } from "@/features/platform/session";
import { listSchoolChoices } from "@/features/platform/support";
import styles from "@/features/platform/ui/console.module.css";
import { formatDay } from "@/lib/format";
import { DataTabs } from "../DataTabs";

export const metadata: Metadata = { title: "Erasure requests · Platform Console" };
export const dynamic = "force-dynamic";

const STAGE_TONE: Record<string, "warning" | "info" | "danger" | "neutral" | "success"> = {
  "Final export": "info",
  "Hold period": "warning",
  "Ready to erase": "danger",
  Erased: "neutral",
  Cancelled: "neutral",
};

export default async function ErasurePage() {
  const owner = await requireOwner();
  const canEdit = owner.role === "owner";
  const today = new Date().toISOString().slice(0, 10);
  const [rows, schools] = await Promise.all([listErasures(owner), listSchoolChoices(owner)]);
  return (
    <div className={styles.page}>
      <PageHeader title="Data export and erasure" subtitle="A school owns its data. Exports are free. Erasure is final and follows set steps.">
        <DataTabs active="erasure" />
      </PageHeader>
      <AlertBanner tone="danger" title="Erasure cannot be undone">
        A final export is created first. The school Director must request it in writing, and a {HOLD_DAYS}-day hold period runs before anything is deleted.
      </AlertBanner>
      <ol className={styles.steps} aria-label="Erasure steps">
        <li className={styles.step}>1 Written request</li>
        <li className={styles.step}>2 Final export</li>
        <li className={styles.step}>3 Hold period</li>
        <li className={styles.step}>4 Erase and certify</li>
      </ol>
      <div className={styles.split}>
        <section className={`${styles.card} ${styles.tableWrap}`} aria-label="Erasure requests">
          <table className={styles.table}>
            <thead>
              <tr>
                <th scope="col">School</th>
                <th scope="col">Requested by</th>
                <th scope="col">Stage</th>
                <th scope="col">Hold ends</th>
                <th scope="col" aria-label="Open" />
              </tr>
            </thead>
            <tbody>
              {rows.length === 0 && <tr><td colSpan={5} className={styles.empty}>No erasure requests.</td></tr>}
              {rows.map((r) => {
                const stage = erasureStage(r, today);
                return (
                  <tr key={r.id}>
                    <td className={styles.strong}>{r.schoolName}</td>
                    <td>{r.signedBy}, {formatDay(r.signedOn)}</td>
                    <td><StatusChip tone={STAGE_TONE[stage]}>{stage}</StatusChip></td>
                    <td>{r.status === "erased" && r.erasedAt ? `Erased ${formatDay(r.erasedAt.toISOString().slice(0, 10))}` : formatDay(r.holdEndsOn)}</td>
                    <td><Link className={styles.link} href={`/console/data/erasure/${r.id}`}>Open</Link></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </section>
        {canEdit && (
          <section className={`${styles.card} ${styles.cardBody} ${styles.side}`} aria-labelledby="request-title">
            <h2 id="request-title" className={styles.cardTitle}>1 Written request</h2>
            <p className={styles.muted}>Upload the Director&apos;s signed letter. The final export starts at once and the hold ends in {HOLD_DAYS} days.</p>
            <ActionForm action={startErasureAction} submitLabel="Record request" pendingLabel="Recording…" variant="danger">
              <Select label="School" name="schoolId" placeholder="Choose a school" options={schools.map((s) => ({ value: s.id, label: s.name }))} required />
              <Input label="Signed by" name="signedBy" placeholder="Mrs A. Bello, Director" required />
              <Input label="Date on the letter" name="signedOn" placeholder="DD/MM/YYYY" required />
              <Input label="Signed letter (PDF, JPG or PNG, up to 2 MB)" name="letter" type="file" accept="application/pdf,image/jpeg,image/png" required />
            </ActionForm>
          </section>
        )}
      </div>
    </div>
  );
}
