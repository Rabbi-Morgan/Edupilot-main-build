"use client";
// One small form whose fields come from the page: this adds the submit button and shows the
// error or "saved" message the server action returns. Submitted by hand (not <form action>) so
// a refused save keeps what was typed; React clears a form after its action runs.
// Used by the fee pages (S9) and the notices pages (S10).
import { startTransition, useActionState, type FormEvent, type ReactNode } from "react";
import { Button } from "@/components/Button/Button";
import styles from "./ActionForm.module.css";

// What every action used with this form returns.
export type FormState = { error?: string; message?: string };

type Props = {
  action: (prev: FormState, form: FormData) => Promise<FormState>;
  submitLabel: string;
  // Shown while the action runs, e.g. "Sending…".
  pendingLabel?: string;
  variant?: "primary" | "secondary" | "danger";
  className?: string;
  children: ReactNode;
};

export function ActionForm({ action, submitLabel, pendingLabel = "Saving…", variant = "primary", className, children }: Props) {
  const [state, run, pending] = useActionState<FormState, FormData>(action, {});
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    startTransition(() => run(data));
  }
  return (
    <form onSubmit={submit} className={className ?? styles.form}>
      {children}
      {state.error && (
        <p className={styles.error} role="alert">
          {state.error}
        </p>
      )}
      {state.message && <p role="status">{state.message}</p>}
      <div className={styles.actions}>
        <Button type="submit" variant={variant} disabled={pending}>
          {pending ? pendingLabel : submitLabel}
        </Button>
      </div>
    </form>
  );
}
