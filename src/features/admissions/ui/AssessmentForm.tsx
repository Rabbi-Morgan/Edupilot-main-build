"use client";
// Test result and interview notes (Figma A11.d2 "Stage" and "Interview notes" cards).
import { useActionState } from "react";
import { Button } from "@/components/Button/Button";
import { Input } from "@/components/Input/Input";
import { useToast } from "@/components/Toast/Toast";
import styles from "@/features/pupils/ui/people.module.css";
import { saveAssessmentAction, type AdmissionFormState } from "../actions";
import own from "./admissions.module.css";

export function AssessmentForm({ id, testResult, notes, readOnly }: { id: string; testResult: string; notes: string; readOnly: boolean }) {
  const toast = useToast();
  const [state, action, pending] = useActionState<AdmissionFormState, FormData>(async (prev, form) => {
    const result = await saveAssessmentAction(prev, form);
    if (result.done) toast({ tone: "success", title: "Notes saved" });
    return result;
  }, {});
  return (
    <form action={action} className={styles.form}>
      <input type="hidden" name="applicationId" value={id} />
      <Input label="Test result" name="testResult" defaultValue={testResult} placeholder="78 of 100 · English and Mathematics" maxLength={200} disabled={readOnly} />
      <label className={styles.form} style={{ gap: 6 }}>
        <span className={styles.legend}>Interview notes</span>
        <textarea
          name="notes"
          defaultValue={notes}
          rows={4}
          maxLength={2000}
          disabled={readOnly}
          className={own.textarea}
        />
      </label>
      {state.error && <p className={styles.error} role="alert">{state.error}</p>}
      {!readOnly && (
        <div className={styles.formActions}>
          <Button type="submit" variant="secondary" disabled={pending}>{pending ? "Saving…" : "Save notes"}</Button>
        </div>
      )}
    </form>
  );
}
