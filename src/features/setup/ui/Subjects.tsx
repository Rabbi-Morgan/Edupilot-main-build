"use client";
// Subjects card (Figma A03.3 "Subjects · Offered per level"): chips grouped by level,
// with a small form to add one and × to remove one. Removing asks nothing yet, because
// in S2 nothing hangs off a subject; from S3/S7 the server refuses if teachers or scores do.
import { useActionState, useState, useTransition } from "react";
import { Button } from "@/components/Button/Button";
import { Input } from "@/components/Input/Input";
import { Select } from "@/components/Select/Select";
import { useToast } from "@/components/Toast/Toast";
import { addSubjectAction, removeSubjectAction, type SetupFormState } from "../actions";
import type { SubjectRow } from "../classes";
import { LEVELS } from "../levels";
import styles from "./setup.module.css";
import { useDoneToast } from "./useDoneToast";

export function Subjects({ subjects }: { subjects: SubjectRow[] }) {
  const [state, action, pending] = useActionState<SetupFormState, FormData>(addSubjectAction, {});
  const [formKey, setFormKey] = useState(0);
  // A fresh form after each add, so the name box is empty for the next subject.
  useDoneToast(state, "Subject added", () => setFormKey((k) => k + 1));
  const [removeError, setRemoveError] = useState<string>();
  const [removing, startTransition] = useTransition();
  const toast = useToast();

  const remove = (subject: SubjectRow) =>
    startTransition(async () => {
      const result = await removeSubjectAction(subject.id);
      setRemoveError(result.error);
      if (result.done) toast({ tone: "success", title: `${subject.name} removed` });
    });

  const levels = LEVELS.filter((l) => subjects.some((s) => s.level === l.key));

  return (
    <section className={styles.card} aria-labelledby="subjects-title">
      <div>
        <h2 id="subjects-title" className={styles.cardTitle}>
          Subjects
        </h2>
        <p className={styles.muted}>Offered per level</p>
      </div>

      {levels.length === 0 && <p className={styles.cardText}>No subjects yet. Add the first one below.</p>}
      {levels.map((level) => (
        <div key={level.key} className={styles.levelGroup}>
          <h3 className={styles.levelName}>{level.label}</h3>
          <ul className={styles.chips}>
            {subjects
              .filter((s) => s.level === level.key)
              .map((s) => (
                <li key={s.id} className={styles.subjectChip}>
                  {s.name}
                  <button
                    type="button"
                    className={styles.chipRemove}
                    aria-label={`Remove ${s.name} from ${level.label}`}
                    disabled={removing}
                    onClick={() => remove(s)}
                  >
                    ×
                  </button>
                </li>
              ))}
          </ul>
        </div>
      ))}
      {removeError && (
        <p className={styles.error} role="alert">
          {removeError}
        </p>
      )}

      <form key={formKey} action={action} className={styles.inlineForm}>
        <Input label="Subject" name="name" placeholder="Mathematics" required autoComplete="off" />
        <Select
          label="Level"
          name="level"
          placeholder="Choose a level"
          options={LEVELS.map((l) => ({ value: l.key, label: l.label }))}
          required
        />
        <Button type="submit" variant="secondary" icon="plus" disabled={pending}>
          Add subject
        </Button>
      </form>
      {state.error && (
        <p className={styles.error} role="alert">
          {state.error}
        </p>
      )}
    </section>
  );
}
