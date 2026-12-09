"use client";
// New correction (Figma A06.11): the new mark and a required reason. The pupil and the day
// are chosen on the page above it, so "Was …" is always the mark of that day.
import { startTransition, useActionState, type FormEvent } from "react";
import { Button } from "@/components/Button/Button";
import { ButtonLink } from "@/components/Button/ButtonLink";
import { Input } from "@/components/Input/Input";
import { Select } from "@/components/Select/Select";
import styles from "@/features/pupils/ui/people.module.css";
import { correctAttendanceAction, type AttendanceFormState } from "../actions";
import { MARK_STATES, markLabel, type MarkState } from "../marks";

export function CorrectionForm({ pupilId, day, current }: { pupilId: string; day: string; current: MarkState }) {
  const [state, action, pending] = useActionState<AttendanceFormState, FormData>(correctAttendanceAction, {});
  // Submitted by hand (not <form action>) so a refused correction keeps the typed reason;
  // React clears a form after its action runs.
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    startTransition(() => action(data));
  }
  return (
    <form onSubmit={submit} className={`${styles.card} ${styles.form}`}>
      <input type="hidden" name="pupilId" value={pupilId} />
      <input type="hidden" name="day" value={day} />
      <Select
        label="New mark"
        name="state"
        options={MARK_STATES.filter((s) => s.key !== current).map((s) => ({ value: s.key, label: s.label }))}
        helper={`Was ${markLabel(current)}`}
      />
      <Input label="Reason (required)" name="reason" required maxLength={300} helper="Shown in the audit log with your name" />
      {state.error && (
        <p className={styles.error} role="alert">
          {state.error}
        </p>
      )}
      <div className={styles.formActions}>
        <ButtonLink href="/attendance/corrections" variant="secondary">
          Cancel
        </ButtonLink>
        <Button type="submit" disabled={pending}>
          {pending ? "Saving…" : "Save correction"}
        </Button>
      </div>
    </form>
  );
}
