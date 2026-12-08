"use client";
// "New session" button and its form: a name and the dates of the three terms.
// Figma A03.2 has the button (2039:266) but no form; it uses the shared Modal and Text
// Field (docs/DESIGN-GAPS.md).
import { useActionState, useState } from "react";
import { Button } from "@/components/Button/Button";
import { Input } from "@/components/Input/Input";
import { Modal } from "@/components/Modal/Modal";
import { createSessionAction, type SetupFormState } from "../actions";
import styles from "./setup.module.css";
import { useDoneToast } from "./useDoneToast";

const TERMS = ["First term", "Second term", "Third term"];

export function NewSession() {
  const [open, setOpen] = useState(false);
  const [formKey, setFormKey] = useState(0);

  return (
    <>
      <Button
        icon="plus"
        onClick={() => {
          setFormKey((k) => k + 1);
          setOpen(true);
        }}
      >
        New session
      </Button>
      <Modal open={open} onClose={() => setOpen(false)} title="New session">
        <SessionForm key={formKey} onDone={() => setOpen(false)} />
      </Modal>
    </>
  );
}

function SessionForm({ onDone }: { onDone: () => void }) {
  const [state, action, pending] = useActionState<SetupFormState, FormData>(createSessionAction, {});
  useDoneToast(state, "Session created", onDone);

  return (
    <form action={action} className={styles.form}>
      <Input label="Session name" name="name" placeholder="2026/27" required autoComplete="off" />
      {TERMS.map((term, i) => (
        <fieldset key={term} className={styles.fieldset}>
          <legend className={styles.legend}>{term}</legend>
          <div className={styles.dateGrid}>
            <Input label="Opens" name={`opens${i + 1}`} type="date" required />
            <Input label="Closes" name={`closes${i + 1}`} type="date" required />
          </div>
        </fieldset>
      ))}
      {state.error && (
        <p className={styles.error} role="alert">
          {state.error}
        </p>
      )}
      <div className={styles.formActions}>
        <Button type="submit" disabled={pending}>
          {pending ? "Creating…" : "Create session"}
        </Button>
        <Button variant="secondary" onClick={onDone}>
          Cancel
        </Button>
      </div>
    </form>
  );
}
