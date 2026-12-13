"use client";
// Figma P01.7 Change status: Active, Grace period (with its end date) or Suspended, and the
// reason, which is required and kept in the platform audit. The Administrator is emailed.
import { startTransition, useActionState, useState } from "react";
import { AlertBanner } from "@/components/AlertBanner/AlertBanner";
import { Button } from "@/components/Button/Button";
import { ButtonLink } from "@/components/Button/ButtonLink";
import { Input } from "@/components/Input/Input";
import { PageHeader } from "@/components/PageHeader/PageHeader";
import { setSchoolStatusAction, type ConsoleFormState } from "../actions";
import styles from "./console.module.css";

const CHOICES = [
  { value: "active", label: "Active", text: "Everyone signs in as normal." },
  { value: "grace", label: "Grace period", text: "Sign-in works. A banner tells the Administrator the licence has lapsed. Set the end date." },
  { value: "suspended", label: "Suspended", text: "Staff and parents cannot sign in. Data is kept. The gate keeps recording scans." },
];

type Props = { schoolId: string; schoolName: string; currentLabel: string; current: string; graceEndsOn: string | null };

export function StatusForm({ schoolId, schoolName, currentLabel, current, graceEndsOn }: Props) {
  const [state, run, pending] = useActionState<ConsoleFormState, FormData>(setSchoolStatusAction, {});
  const [choice, setChoice] = useState(current === "onboarding" ? "active" : current);
  return (
    <form
      className={styles.page}
      onSubmit={(event) => {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        startTransition(() => run(data));
      }}
    >
      <input type="hidden" name="schoolId" value={schoolId} />
      <PageHeader
        title="Change status"
        subtitle={`${schoolName} · currently ${currentLabel}`}
        actions={
          <div className={styles.row}>
            <ButtonLink href={`/console/schools/${schoolId}`} variant="secondary">
              Cancel
            </ButtonLink>
            <Button type="submit" disabled={pending}>
              {pending ? "Applying…" : "Apply status"}
            </Button>
          </div>
        }
      />
      <div className={styles.split}>
        <div className={styles.side}>
          {state.error && (
            <AlertBanner tone="danger" title="The status was not changed">
              {state.error}
            </AlertBanner>
          )}
          {state.message && <AlertBanner tone="success" title={state.message} />}
          <fieldset className={`${styles.card} ${styles.cardBody}`}>
            <legend className={styles.cardTitle}>New status</legend>
            {CHOICES.map((c) => (
              <label key={c.value} className={styles.choice}>
                <input type="radio" name="status" value={c.value} checked={choice === c.value} onChange={() => setChoice(c.value)} />
                <span className={styles.switchText}>
                  <span className={styles.strong}>{c.label}</span>
                  <span className={styles.itemLine}>{c.text}</span>
                </span>
              </label>
            ))}
            <div className={styles.fields}>
              <Input label="Grace ends on" name="graceEndsOn" type="date" defaultValue={graceEndsOn ?? ""} disabled={choice !== "grace"} required={choice === "grace"} />
              <Input label="Reason (logged)" name="reason" placeholder="Renewal payment pending" required minLength={3} />
            </div>
          </fieldset>
        </div>
        <div className={`${styles.card} ${styles.cardBody}`}>
          <h2 className={styles.cardTitle}>What happens</h2>
          <p className={styles.itemLine}>The change is written to the platform audit with your name.</p>
          <p className={styles.itemLine}>The Administrator is emailed.</p>
          <p className={styles.itemLine}>Pupil, staff and parent records are not touched.</p>
          <p className={styles.itemLine}>You can change the status again at any time.</p>
        </div>
      </div>
    </form>
  );
}
