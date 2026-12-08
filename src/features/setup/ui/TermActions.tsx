"use client";
// The buttons on a term row (Figma A03.2): "Close term" on the open term, "Open term" and
// "Edit dates" on upcoming ones. Closed terms cannot be changed.
// Closing asks first, because from S7 it locks score entry for the term.
import { useActionState, useState, useTransition } from "react";
import { Button } from "@/components/Button/Button";
import { Input } from "@/components/Input/Input";
import { Modal } from "@/components/Modal/Modal";
import { useToast } from "@/components/Toast/Toast";
import { closeTermAction, openTermAction, updateTermDatesAction, type SetupFormState } from "../actions";
import type { TermRow } from "../terms";
import styles from "./setup.module.css";
import { useDoneToast } from "./useDoneToast";

export function TermActions({ term, sessionName }: { term: TermRow; sessionName: string }) {
  const [confirming, setConfirming] = useState(false);
  const [editing, setEditing] = useState(false);
  const [error, setError] = useState<string>();
  const [pending, startTransition] = useTransition();
  const toast = useToast();
  const label = `${sessionName} ${term.name.toLowerCase()}`;

  const change = (work: () => Promise<SetupFormState>, done: string) =>
    startTransition(async () => {
      const result = await work();
      setError(result.error);
      if (result.done) {
        setConfirming(false);
        toast({ tone: "success", title: done });
      }
    });

  if (term.status === "closed") return null;

  return (
    <div className={styles.rowActions}>
      {term.status === "open" ? (
        <Button size="sm" variant="secondary" onClick={() => setConfirming(true)}>
          Close term
        </Button>
      ) : (
        <>
          <Button size="sm" variant="secondary" disabled={pending} onClick={() => change(() => openTermAction(term.id), "Term opened")}>
            Open term
          </Button>
          <Button size="sm" variant="ghost" onClick={() => setEditing(true)}>
            Edit dates
          </Button>
        </>
      )}
      {error && !confirming && (
        <p className={styles.error} role="alert">
          {error}
        </p>
      )}

      <Modal
        open={confirming}
        onClose={() => setConfirming(false)}
        title={`Close the ${label}?`}
        actions={
          <>
            <Button variant="danger" disabled={pending} onClick={() => change(() => closeTermAction(term.id), "Term closed")}>
              {pending ? "Closing…" : "Close term"}
            </Button>
            <Button variant="secondary" onClick={() => setConfirming(false)}>
              Cancel
            </Button>
          </>
        }
      >
        <p className={styles.cardText}>
          Closing a term locks score entry for it. A closed term cannot be opened again.
        </p>
        {error && (
          <p className={styles.error} role="alert">
            {error}
          </p>
        )}
      </Modal>

      <Modal open={editing} onClose={() => setEditing(false)} title={`Edit dates · ${label}`}>
        {editing && <DatesForm term={term} onDone={() => setEditing(false)} />}
      </Modal>
    </div>
  );
}

function DatesForm({ term, onDone }: { term: TermRow; onDone: () => void }) {
  const [state, action, pending] = useActionState<SetupFormState, FormData>(updateTermDatesAction, {});
  useDoneToast(state, "Dates saved", onDone);

  return (
    <form action={action} className={styles.form}>
      <input type="hidden" name="termId" value={term.id} />
      <div className={styles.dateGrid}>
        <Input label="Opens" name="opensOn" type="date" defaultValue={term.opensOn} required />
        <Input label="Closes" name="closesOn" type="date" defaultValue={term.closesOn} required />
      </div>
      {state.error && (
        <p className={styles.error} role="alert">
          {state.error}
        </p>
      )}
      <div className={styles.formActions}>
        <Button type="submit" disabled={pending}>
          {pending ? "Saving…" : "Save dates"}
        </Button>
        <Button variant="secondary" onClick={onDone}>
          Cancel
        </Button>
      </div>
    </form>
  );
}
