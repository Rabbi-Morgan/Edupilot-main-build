"use client";
// "Add class" button, and "Edit" on each class, with one form for both.
// Figma A03.3 (2039:481) has the buttons but no form; it uses the shared Modal, Text Field
// and Select (docs/DESIGN-GAPS.md). Arms are typed as a list: "A, B" → 5A, 5B.
import { useActionState, useState } from "react";
import { Button } from "@/components/Button/Button";
import { Input } from "@/components/Input/Input";
import { Modal } from "@/components/Modal/Modal";
import { Select } from "@/components/Select/Select";
import { saveClassAction, type SetupFormState } from "../actions";
import type { ClassRow } from "../classes";
import { LEVELS } from "../levels";
import styles from "./setup.module.css";
import { useDoneToast } from "./useDoneToast";

export function ClassForm({ existing }: { existing?: ClassRow }) {
  const [open, setOpen] = useState(false);
  const [formKey, setFormKey] = useState(0);
  const title = existing ? `Edit ${existing.name}` : "Add class";

  return (
    <>
      {existing ? (
        <Button size="sm" variant="ghost" onClick={() => setOpen(true)}>
          Edit
        </Button>
      ) : (
        <Button
          icon="plus"
          onClick={() => {
            setFormKey((k) => k + 1);
            setOpen(true);
          }}
        >
          Add class
        </Button>
      )}
      <Modal open={open} onClose={() => setOpen(false)} title={title}>
        {open && <Fields key={formKey} existing={existing} onDone={() => setOpen(false)} />}
      </Modal>
    </>
  );
}

function Fields({ existing, onDone }: { existing?: ClassRow; onDone: () => void }) {
  const [state, action, pending] = useActionState<SetupFormState, FormData>(saveClassAction, {});
  useDoneToast(state, existing ? "Class saved" : "Class added", onDone);

  return (
    <form action={action} className={styles.form}>
      {existing && <input type="hidden" name="classId" value={existing.id} />}
      <Input label="Class name" name="name" placeholder="Primary 5" defaultValue={existing?.name} required autoComplete="off" />
      <Select
        label="Level"
        name="level"
        placeholder="Choose a level"
        options={LEVELS.map((l) => ({ value: l.key, label: l.label }))}
        defaultValue={existing?.level}
        required
      />
      <Input
        label="Arms"
        name="arms"
        placeholder="A, B"
        defaultValue={existing?.arms.map((a) => a.name).join(", ")}
        helper="Separate with commas. A class that is not split has one arm, e.g. A."
        required
        autoComplete="off"
      />
      {state.error && (
        <p className={styles.error} role="alert">
          {state.error}
        </p>
      )}
      <div className={styles.formActions}>
        <Button type="submit" disabled={pending}>
          {pending ? "Saving…" : existing ? "Save class" : "Add class"}
        </Button>
        <Button variant="secondary" onClick={onDone}>
          Cancel
        </Button>
      </div>
    </form>
  );
}
