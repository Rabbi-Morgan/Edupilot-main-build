// /console/data/erasure/[id] — one erasure request, Figma P06.m (2072:1194): the four steps with
// their state, Cancel request, and step 4 (type the school's name to erase), then the certificate.
import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ActionForm } from "@/components/ActionForm/ActionForm";
import { AlertBanner } from "@/components/AlertBanner/AlertBanner";
import { Input } from "@/components/Input/Input";
import { PageHeader } from "@/components/PageHeader/PageHeader";
import { StatusChip, type ChipTone } from "@/components/StatusChip/StatusChip";
import { getErasure } from "@/features/platform/erasure";
import { erasureSteps, type StepState } from "@/features/platform/erasure-rules";
import { cancelErasureAction, eraseSchoolAction } from "@/features/platform/ops-actions";
import { requireOwner } from "@/features/platform/session";
import styles from "@/features/platform/ui/console.module.css";
import { formatDay, formatWhen } from "@/lib/format";

export const metadata: Metadata = { title: "Erasure · Platform Console", robots: { index: false } };
export const dynamic = "force-dynamic";

const STEP: Record<StepState, { label: string; tone: ChipTone }> = {
  done: { label: "Done", tone: "success" },
  in_progress: { label: "In progress", tone: "warning" },
  locked: { label: "Locked", tone: "neutral" },
  cancelled: { label: "Cancelled", tone: "neutral" },
};

export default async function ErasureRequestPage({ params }: PageProps<"/console/data/erasure/[id]">) {
  const owner = await requireOwner();
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const e = await getErasure(owner, id);
  if (!e) notFound();
  const now = new Date();
  const today = now.toISOString().slice(0, 10);
  const steps = erasureSteps(e, today);
  const canEdit = owner.role === "owner";
  const card = (title: string, state: StepState, lines: (string | null)[]) => (
    <div className={styles.itemCard}>
      <div className={styles.itemTop}>
        <span className={styles.itemTitle}>{title}</span>
        <StatusChip tone={STEP[state].tone}>{STEP[state].label}</StatusChip>
      </div>
      {lines.filter(Boolean).map((l) => (
        <span key={l} className={styles.itemLine}>{l}</span>
      ))}
    </div>
  );
  return (
    <div className={styles.page}>
      <PageHeader title="Erasure" subtitle={e.schoolName}>
        <Link className={styles.link} href="/console/data/erasure">← Erasure requests</Link>
      </PageHeader>
      {e.status === "erased" ? (
        <AlertBanner tone="success" title={`Erased ${e.erasedAt ? formatWhen(e.erasedAt, now) : ""}`}>
          Certificate {e.certificateNumber}. <Link className={styles.link} href={`/console/certificate/${e.id}`}>Open the certificate</Link>
        </AlertBanner>
      ) : e.status === "cancelled" ? (
        <AlertBanner title="Cancelled">Cancelled by {e.cancelledBy}: {e.cancelReason}. Nothing was deleted.</AlertBanner>
      ) : (
        <AlertBanner tone="danger" title="Cannot be undone">A final export is created first.</AlertBanner>
      )}
      <section className={`${styles.card} ${styles.cardBody}`} aria-label="Steps">
        {card("1 Written request", steps.request, [`${e.signedBy}, ${formatDay(e.signedOn)}`, `Recorded by ${e.recordedBy}`])}
        {e.hasLetter && canEdit && (
          <a className={styles.link} href={`/console/data/erasure/${e.id}/letter`}>Open the signed letter</a>
        )}
        {card("2 Final export", steps.export, [
          e.finalExportReadyAt ? `Created ${formatWhen(e.finalExportReadyAt, now)}` : "Being made by the next tick",
          e.finalExportDownloadedAt ? `Downloaded ${formatWhen(e.finalExportDownloadedAt, now)}` : e.finalExportReadyAt && e.status === "hold" ? "Download it from Exports and give it to the school" : null,
        ])}
        {card("3 Hold period", steps.hold, [`Ends ${formatDay(e.holdEndsOn)}`, e.status === "hold" ? "Nothing is deleted yet" : null])}
        {card("4 Erase and certify", steps.erase, [
          e.status === "erased" ? `${(e.rowsDeleted ?? 0).toLocaleString("en-NG")} rows deleted by ${e.erasedBy}` : steps.erase === "locked" ? "Unlocks when the hold ends and the final export is ready" : "Ready",
          e.backupsClearOn ? `Older backups expire by ${formatDay(e.backupsClearOn)}` : null,
        ])}
      </section>
      {e.status === "hold" && canEdit && (
        <div className={styles.split}>
          {steps.erase === "in_progress" && (
            <section className={`${styles.card} ${styles.cardBody}`} aria-labelledby="erase-title">
              <h2 id="erase-title" className={styles.cardTitle}>Erase and certify</h2>
              <p className={styles.itemLine}>Every record of {e.schoolName} is deleted now: pupils, staff, results, fees, messages, accounts. Only the certificate stays.</p>
              <ActionForm action={eraseSchoolAction} submitLabel="Erase this school" pendingLabel="Erasing…" variant="danger">
                <input type="hidden" name="erasureId" value={e.id} />
                <Input label={`Type the school's name: ${e.schoolName}`} name="schoolName" autoComplete="off" required />
              </ActionForm>
            </section>
          )}
          <section className={`${styles.card} ${styles.cardBody}`} aria-labelledby="cancel-title">
            <h2 id="cancel-title" className={styles.cardTitle}>Cancel request</h2>
            <ActionForm action={cancelErasureAction} submitLabel="Cancel request" variant="secondary">
              <input type="hidden" name="erasureId" value={e.id} />
              <Input label="Reason" name="reason" placeholder="The Director withdrew the request" required />
            </ActionForm>
          </section>
        </div>
      )}
    </div>
  );
}
