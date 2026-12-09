"use client";
// One small form on a fee page: the fields come from the page, this adds the submit button and
// shows the error or "saved" message. Submitted by hand (not <form action>) so a refused save
// keeps what was typed; React clears a form after its action runs.
import { startTransition, useActionState, type FormEvent, type ReactNode } from "react";
import { Button } from "@/components/Button/Button";
import styles from "@/features/pupils/ui/people.module.css";
import type { FeeFormState } from "../actions";

type Props = {
  action: (prev: FeeFormState, form: FormData) => Promise<FeeFormState>;
  submitLabel: string;
  variant?: "primary" | "secondary" | "danger";
  className?: string;
  children: ReactNode;
};

export function ActionForm({ action, submitLabel, variant = "primary", className, children }: Props) {
  const [state, run, pending] = useActionState<FeeFormState, FormData>(action, {});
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
      <div className={styles.formActions}>
        <Button type="submit" variant={variant} disabled={pending}>
          {pending ? "Saving…" : submitLabel}
        </Button>
      </div>
    </form>
  );
}
