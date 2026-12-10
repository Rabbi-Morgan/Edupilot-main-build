// /promotion/review/[armId] — Class review (Figma A10.d2 / A10.m2). Each pupil's yearly average
// (approved terms only, with "2 of 3 terms" when not all were approved), the suggestion, the
// Director's decision and reason, and the arm for next session (management reshuffles arms).
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ActionForm } from "@/components/ActionForm/ActionForm";
import { AlertBanner } from "@/components/AlertBanner/AlertBanner";
import { ButtonLink } from "@/components/Button/ButtonLink";
import { Input } from "@/components/Input/Input";
import { PageHeader } from "@/components/PageHeader/PageHeader";
import { Select } from "@/components/Select/Select";
import { StatusChip, type ChipTone } from "@/components/StatusChip/StatusChip";
import { Table } from "@/components/Table/Table";
import { requireActor } from "@/features/auth/current-user";
import feeStyles from "@/features/fees/ui/fees.module.css";
import { can } from "@/features/permissions/actor";
import { confirmClassAction, nextArmAction, outcomeAction } from "@/features/promotion/actions";
import { getClassReview, type ReviewPupil } from "@/features/promotion/review";
import { OUTCOME_LABEL } from "@/features/promotion/rules";
import styles from "@/features/promotion/ui/promotion.module.css";
import peopleStyles from "@/features/pupils/ui/people.module.css";

export const metadata: Metadata = { title: "Class review · Edupilot" };

const TONE: Record<string, ChipTone> = { promote: "success", repeat: "warning", decide: "danger" };

function Outcome({ value }: { value: string }) {
  return <StatusChip tone={TONE[value] ?? "neutral"}>{OUTCOME_LABEL[value as keyof typeof OUTCOME_LABEL] ?? value}</StatusChip>;
}

export default async function ClassReviewPage({ params }: PageProps<"/promotion/review/[armId]">) {
  const actor = await requireActor();
  if (!can(actor, "promotion.view")) notFound();
  const { armId } = await params;
  const review = await getClassReview(actor, armId);
  if (!review) notFound();
  const draft = review.status === "draft";
  const decides = can(actor, "promotion.decide") && draft;
  const manages = can(actor, "promotion.manage") && draft;
  const repeats = review.pupils.filter((p) => p.suggested === "repeat").length;
  const open = review.pupils.filter((p) => p.outcome === "decide").length;
  const words = ["No", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine"];
  const count = (n: number) => words[n] ?? String(n);

  return (
    <div className={peopleStyles.page}>
      <PageHeader
        title={review.arm.name}
        subtitle={`${review.pupils.length} pupil${review.pupils.length === 1 ? "" : "s"} · ${review.graduates ? "graduates" : `moves to ${review.movesTo ?? "(not set on the Rules page)"}`}`}
        actions={
          <div className={styles.headerActions}>
            <ButtonLink href="/promotion" variant="secondary">
              Back to classes
            </ButtonLink>
            {manages && !review.reviewed && (
              <ActionForm action={confirmClassAction} submitLabel="Confirm this class" pendingLabel="Confirming…" className={styles.bare}>
                <input type="hidden" name="armId" value={review.arm.id} />
              </ActionForm>
            )}
          </div>
        }
      />
      {open > 0 ? (
        <AlertBanner tone="warning" title={`${count(open)} pupil${open === 1 ? " needs" : "s need"} a decision`}>
          There is no approved scored term for {open === 1 ? "this pupil" : "these pupils"}, or the class uses rubric levels. The Director chooses
          the outcome.
        </AlertBanner>
      ) : (
        <AlertBanner tone="info" title={repeats ? `${count(repeats)} pupil${repeats === 1 ? " is" : "s are"} suggested to repeat` : "Every pupil is suggested to move up"}>
          {decides ? "Change any outcome below and add a reason. Reasons are kept in the audit log." : "The Director can change any outcome, with a reason."}
        </AlertBanner>
      )}
      {review.reviewed && draft && <p className={styles.note}>This class is confirmed.</p>}

      <Table<ReviewPupil, "pupil" | "change" | "decision" | "arm">
        caption={`${review.arm.name} pupils`}
        columns={[
          { key: "pupil", header: "Pupil" },
          { key: "average", header: "Yearly average" },
          { key: "suggested", header: "Suggested" },
          { key: "decision", header: "Director decision" },
          { key: "reason", header: "Reason" },
          { key: "arm", header: "Next session" },
          ...(decides || manages ? [{ key: "change" as const, header: "", width: 260 }] : []),
        ]}
        rows={review.pupils}
        rowKey={(p) => p.pupilId}
        render={{
          pupil: (p) => (
            <div>
              <strong>{p.name}</strong>
              <div className={styles.note}>{p.admissionNumber}</div>
            </div>
          ),
          average: (p) => (
            <div>
              {p.average === null ? "—" : `${p.average.toFixed(1)}%`}
              <div className={styles.note}>{p.termsNote}</div>
              {p.belowRequired.length > 0 && <div className={styles.note}>Below the pass mark in {p.belowRequired.join(", ")}</div>}
            </div>
          ),
          suggested: (p) => <Outcome value={p.suggested} />,
          decision: (p) => <Outcome value={p.outcome} />,
          reason: (p) => p.reason || <span className={styles.note}>{p.decided ? "" : "—"}</span>,
          arm: (p) => p.toArmName || "—",
          change: (p) => (
            <details className={feeStyles.details}>
              <summary>Change</summary>
              <div className={styles.rowForm}>
                {decides && (
                  <ActionForm action={outcomeAction} submitLabel="Save outcome" className={styles.rowForm}>
                    <input type="hidden" name="pupilId" value={p.pupilId} />
                    <Select
                      label="Outcome"
                      name="outcome"
                      defaultValue={p.outcome === "decide" ? "" : p.outcome}
                      placeholder="Choose"
                      options={[
                        { value: "promote", label: review.graduates ? "Graduate" : "Promote" },
                        { value: "repeat", label: "Repeat" },
                      ]}
                    />
                    <Input label="Reason" name="reason" defaultValue={p.reason} placeholder="e.g. Strong improvement in third term" />
                  </ActionForm>
                )}
                {manages && p.outcome !== "decide" && !(review.graduates && p.outcome === "promote") && (
                  <ActionForm action={nextArmAction} submitLabel="Save arm" variant="secondary" className={styles.rowForm}>
                    <input type="hidden" name="pupilId" value={p.pupilId} />
                    <Select
                      label="Arm next session"
                      name="armId"
                      defaultValue={p.toArmId ?? ""}
                      options={(p.outcome === "repeat" ? p.choices.repeat : p.choices.promote).map((a) => ({ value: a.id, label: a.name }))}
                    />
                  </ActionForm>
                )}
              </div>
            </details>
          ),
        }}
        empty="No pupils in this class."
      />
    </div>
  );
}
