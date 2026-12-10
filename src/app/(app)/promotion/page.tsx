// /promotion — Promotion run (Figma A10.d1 / A10.m1). The proposal per class arm, the totals, and
// the Director's buttons: apply ("Confirm all classes"), undo, lock. Owner's answers: averages
// use approved terms only; undo is allowed until the Director locks it or the next session's
// first term opens.
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ActionForm } from "@/components/ActionForm/ActionForm";
import { AlertBanner } from "@/components/AlertBanner/AlertBanner";
import { PageHeader } from "@/components/PageHeader/PageHeader";
import { StatCard } from "@/components/StatCard/StatCard";
import { StatusChip } from "@/components/StatusChip/StatusChip";
import { Table } from "@/components/Table/Table";
import { requireActor } from "@/features/auth/current-user";
import feeStyles from "@/features/fees/ui/fees.module.css";
import { can } from "@/features/permissions/actor";
import { applyAction, lockAction, proposalAction, undoAction } from "@/features/promotion/actions";
import { getPromotion } from "@/features/promotion/review";
import styles from "@/features/promotion/ui/promotion.module.css";
import peopleStyles from "@/features/pupils/ui/people.module.css";
import { termName } from "@/features/setup/terms";
import { NewSession } from "@/features/setup/ui/NewSession";
import { formatDateTime } from "@/lib/format";

export const metadata: Metadata = { title: "Promotion · Edupilot" };

export default async function PromotionPage() {
  const actor = await requireActor();
  if (!can(actor, "promotion.view")) notFound();
  const p = await getPromotion(actor);
  if (!p) {
    return (
      <div className={peopleStyles.page}>
        <PageHeader title="Promotion" subtitle="Promotion follows a session's results." />
        <AlertBanner tone="info" title="No session has started yet">
          Add a session and open its first term under School setup → Sessions and terms.
        </AlertBanner>
      </div>
    );
  }
  const manages = can(actor, "promotion.manage");
  const decides = can(actor, "promotion.decide");
  const draft = !p.run || p.run.status === "draft";
  const approvedNote = p.approvedTerms.map((t) => `${termName(t.number)}: ${t.arms} of ${p.totals.arms || p.arms.length} classes`).join(" · ");

  return (
    <div className={peopleStyles.page}>
      <PageHeader
        title="Promotion"
        subtitle={`${p.sessionName} to ${p.nextSession?.name ?? "the next session"} · The Director decides every outcome.`}
        actions={
          <div className={styles.headerActions}>
            {manages && draft && (
              <ActionForm action={proposalAction} submitLabel={p.run ? "Update proposal" : "Make proposal"} pendingLabel="Working…" variant="secondary" className={styles.bare}>
                {null}
              </ActionForm>
            )}
            {decides && draft && p.run && (
              <ActionForm action={applyAction} submitLabel="Confirm all classes" pendingLabel="Moving pupils…" className={styles.bare}>
                {null}
              </ActionForm>
            )}
          </div>
        }
      />

      {!p.sessionEnded && (
        <AlertBanner tone="warning" title="Preview only">
          Promotion unlocks after the third term closes. Suggested outcomes follow the pass mark on the Rules page and use approved
          terms only ({approvedNote}).
        </AlertBanner>
      )}
      {p.run?.status === "applied" && (
        <AlertBanner tone="success" title={`Promotion applied on ${formatDateTime(p.run.appliedAt)}`}>
          Pupils are in their new classes for {p.nextSession?.name}.{" "}
          {p.mayUndo ? "The Director can undo it until it is locked or the first term opens." : "The first term has opened, so it can no longer be undone."}
        </AlertBanner>
      )}
      {p.run?.status === "locked" && (
        <AlertBanner tone="info" title={`Promotion locked on ${formatDateTime(p.run.lockedAt)}`}>
          It can no longer be undone. See History for who moved where.
        </AlertBanner>
      )}
      {p.run && !draft && decides && (
        <div className={styles.headerActions}>
          {p.mayUndo && (
            <ActionForm action={undoAction} submitLabel="Undo promotion" pendingLabel="Undoing…" variant="secondary" className={styles.bare}>
              {null}
            </ActionForm>
          )}
          {p.run.status === "applied" && (
            <ActionForm action={lockAction} submitLabel="Lock promotion" pendingLabel="Locking…" variant="danger" className={styles.bare}>
              {null}
            </ActionForm>
          )}
        </div>
      )}
      {!p.nextSession && (
        <div className={peopleStyles.card}>
          <h2 className={peopleStyles.cardTitle}>Next session</h2>
          <p className={peopleStyles.cardText}>Pupils move into the next session. Create it before confirming promotion.</p>
          {can(actor, "school.manage") ? <NewSession /> : <p className={styles.note}>The Administrator or Director creates sessions.</p>}
        </div>
      )}
      {p.missingSteps.length > 0 && (
        <AlertBanner tone="warning" title="Some classes have nowhere to move to">
          Set where {p.missingSteps.join(", ")} move{p.missingSteps.length === 1 ? "s" : ""} to on the <Link href="/promotion/rules">Rules page</Link>.
        </AlertBanner>
      )}

      {!p.run ? (
        <AlertBanner tone="info" title="No proposal yet">
          {manages
            ? "Make the proposal to see each pupil's yearly average and suggested outcome. Nothing moves until the Director confirms."
            : "Management makes the proposal; the Director decides."}
        </AlertBanner>
      ) : (
        <>
          <div className={feeStyles.tiles}>
            <StatCard label="Pupils" value={String(p.totals.pupils)} delta={`${p.totals.arms} class arm${p.totals.arms === 1 ? "" : "s"}`} />
            <StatCard label="Promote" value={String(p.totals.promote)} delta="Suggested or decided" />
            <StatCard
              label="Repeat"
              value={String(p.totals.repeat)}
              delta={p.totals.decide ? `${p.totals.decide} need a decision` : "Director decides"}
              deltaTone={p.totals.decide ? "danger" : "neutral"}
            />
            <StatCard label="Graduate" value={String(p.totals.graduate)} delta="Leaving" deltaTone="neutral" />
          </div>
          <Table
            caption="Classes"
            columns={[
              { key: "name", header: "Class" },
              { key: "pupils", header: "Pupils" },
              { key: "promote", header: "Promote" },
              { key: "repeat", header: "Repeat" },
              { key: "movesTo", header: "Moves to" },
              { key: "status", header: "Status" },
              { key: "open", header: "", width: 90 },
            ]}
            rows={p.arms}
            rowKey={(a) => a.id}
            render={{
              name: (a) => <strong>{a.name}</strong>,
              repeat: (a) => (a.decide ? `${a.repeat} (+${a.decide} to decide)` : a.repeat),
              movesTo: (a) => a.movesTo ?? <StatusChip tone="warning">Not set</StatusChip>,
              status: (a) =>
                a.reviewed || !draft ? (
                  <StatusChip tone="success">Reviewed</StatusChip>
                ) : (
                  <StatusChip tone="warning">Needs review</StatusChip>
                ),
              open: (a) => (
                <Link className={feeStyles.link} href={`/promotion/review/${a.id}`}>
                  Review
                </Link>
              ),
            }}
            empty="No pupils in any class."
          />
          {draft && p.run && (
            <p className={styles.note}>Proposal made {formatDateTime(p.run.proposedAt)}. Updating it keeps every decision and arm, and clears the Reviewed marks.</p>
          )}
        </>
      )}
    </div>
  );
}
