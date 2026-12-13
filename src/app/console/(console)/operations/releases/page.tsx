// /console/operations/releases — Figma P04 Releases table, "Release v2.5.0" and "Roll back"
// (S24). A log kept by hand: the deploy itself happens at the hosting provider.
import type { Metadata } from "next";
import { ActionForm } from "@/components/ActionForm/ActionForm";
import { AlertBanner } from "@/components/AlertBanner/AlertBanner";
import { Checkbox } from "@/components/Checkbox/Checkbox";
import { Input } from "@/components/Input/Input";
import { PageHeader } from "@/components/PageHeader/PageHeader";
import { StatusChip } from "@/components/StatusChip/StatusChip";
import { addReleaseAction, releaseAction, releaseStepsAction, rollBackAction } from "@/features/platform/ops-actions";
import { listReleases, RELEASE_STEPS } from "@/features/platform/releases";
import { requireOwner } from "@/features/platform/session";
import styles from "@/features/platform/ui/console.module.css";
import { formatWhen } from "@/lib/format";
import { OpsTabs } from "../OpsTabs";

export const metadata: Metadata = { title: "Releases · Platform Console" };
export const dynamic = "force-dynamic";

const TONE = { live: "success", staged: "info", previous: "neutral" } as const;

export default async function ReleasesPage() {
  const owner = await requireOwner();
  const canEdit = owner.role === "owner";
  const releases = await listReleases();
  const live = releases.find((r) => r.status === "live");
  const staged = releases.filter((r) => r.status === "staged");
  const now = new Date();
  return (
    <div className={styles.page}>
      <PageHeader title="Operations" subtitle="Release log. Deploy at the hosting provider, then record it here.">
        <OpsTabs active="/console/operations/releases" />
      </PageHeader>
      {staged.length > 0 && (
        <AlertBanner tone="warning" title={`${staged[0].version} is staged`}>
          Release outside school hours{live ? ` and keep ${live.version} ready to roll back` : ""}.
        </AlertBanner>
      )}
      <div className={styles.split}>
        <section className={`${styles.card} ${styles.tableWrap}`} aria-label="Releases">
          <table className={styles.table}>
            <thead>
              <tr>
                <th scope="col">Version</th>
                <th scope="col">Notes</th>
                <th scope="col">Status</th>
                <th scope="col">Live since</th>
              </tr>
            </thead>
            <tbody>
              {releases.length === 0 && <tr><td colSpan={4} className={styles.empty}>No releases recorded yet.</td></tr>}
              {releases.map((r) => (
                <tr key={r.id}>
                  <td className={styles.mono}>{r.version}</td>
                  <td>{r.notes || "—"}</td>
                  <td><StatusChip tone={TONE[r.status]}>{r.status === "live" ? "Live" : r.status === "staged" ? "Staged" : "Previous"}</StatusChip></td>
                  <td>{r.wentLiveAt ? formatWhen(r.wentLiveAt, now) : "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
        {canEdit && (
          <section className={`${styles.card} ${styles.cardBody} ${styles.side}`} aria-labelledby="stage-title">
            <h2 id="stage-title" className={styles.cardTitle}>Stage a release</h2>
            <ActionForm action={addReleaseAction} submitLabel="Stage">
              <Input label="Version" name="version" placeholder="v2.5.0" required />
              <Input label="Notes" name="notes" placeholder="What changes for schools" />
            </ActionForm>
            {live && (
              <ActionForm action={rollBackAction} submitLabel={`Roll back ${live.version}`} variant="danger">
                <p className={styles.muted}>Records that the previous version is live again.</p>
              </ActionForm>
            )}
          </section>
        )}
      </div>
      {canEdit &&
        staged.map((r) => (
          <section key={r.id} className={`${styles.card} ${styles.cardBody}`} aria-label={`Release steps for ${r.version}`}>
            <h2 className={styles.cardTitle}>Release steps: {r.version}</h2>
            <ActionForm action={releaseStepsAction} submitLabel="Save steps" variant="secondary">
              <input type="hidden" name="releaseId" value={r.id} />
              {RELEASE_STEPS.map((s) => (
                <Checkbox key={s.key} name="steps" value={s.key} label={s.label} defaultChecked={r.steps.includes(s.key)} />
              ))}
            </ActionForm>
            <ActionForm action={releaseAction} submitLabel={`Release ${r.version}`}>
              <input type="hidden" name="releaseId" value={r.id} />
              <p className={styles.muted}>{r.steps.length} of {RELEASE_STEPS.length} steps ticked. Every step must be ticked first.</p>
            </ActionForm>
          </section>
        ))}
    </div>
  );
}
