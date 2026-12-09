"use client";
// The approval buttons (Figma A07.2 "Approve all complete", A07.12 "Approve" and "Reopen" with
// "Reason for reopening"). Each is a small form so the server decides; errors show here.
import { startTransition, useActionState, type FormEvent } from "react";
import { Button } from "@/components/Button/Button";
import { Input } from "@/components/Input/Input";
import styles from "@/features/pupils/ui/people.module.css";
import { approveAllAction, approveClassAction, reopenClassAction, type ResultsFormState } from "../actions";
import own from "./results.module.css";

function ErrorLine({ error }: { error?: string }) {
  return error ? (
    <p className={styles.error} role="alert">
      {error}
    </p>
  ) : null;
}

export function ApproveClassButton({ armId, label = "Approve" }: { armId: string; label?: string }) {
  const [state, action, pending] = useActionState<ResultsFormState, FormData>(approveClassAction, {});
  return (
    <form action={action} className={own.actions}>
      <input type="hidden" name="armId" value={armId} />
      <Button type="submit" disabled={pending}>
        {pending ? "Approving…" : label}
      </Button>
      <ErrorLine error={state.error} />
    </form>
  );
}

export function ApproveAllButton() {
  const [state, action, pending] = useActionState<ResultsFormState>(approveAllAction, {});
  return (
    <form action={action} className={own.actions}>
      <Button type="submit" disabled={pending}>
        {pending ? "Approving…" : "Approve all complete"}
      </Button>
      <ErrorLine error={state.error} />
    </form>
  );
}

export function ReopenForm({ armId }: { armId: string }) {
  const [state, action, pending] = useActionState<ResultsFormState, FormData>(reopenClassAction, {});
  // Submitted by hand so a refused reopen keeps the typed reason.
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    startTransition(() => action(data));
  }
  return (
    <form onSubmit={submit} className={`${styles.card} ${styles.form}`}>
      <input type="hidden" name="armId" value={armId} />
      <Input label="Reason for reopening" name="reason" required maxLength={300} helper="Shown in the history and to the teacher." />
      <ErrorLine error={state.error} />
      <div className={styles.formActions}>
        <Button type="submit" variant="secondary" disabled={pending}>
          {pending ? "Reopening…" : "Reopen"}
        </Button>
      </div>
    </form>
  );
}
