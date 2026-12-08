"use client";
// Subjects card on the pupil's page: which of the level's subjects this pupil takes
// (plan S3 "subject-to-pupil assignment"). New pupils start with every subject of their
// level. No Figma frame (docs/DESIGN-GAPS.md); it uses the Figma checkbox.
import { useActionState } from "react";
import { Button } from "@/components/Button/Button";
import { Checkbox } from "@/components/Checkbox/Checkbox";
import { useToast } from "@/components/Toast/Toast";
import { savePupilSubjectsAction, type PupilFormState } from "../actions";
import styles from "./people.module.css";

export function PupilSubjects({
  pupilId,
  subjects,
  canEdit,
}: {
  pupilId: string;
  subjects: { id: string; name: string; taken: boolean }[];
  canEdit: boolean;
}) {
  const toast = useToast();
  const [state, action, pending] = useActionState<PupilFormState, FormData>(async (prev, form) => {
    const result = await savePupilSubjectsAction(prev, form);
    if (result.done) toast({ tone: "success", title: "Subjects saved" });
    return result;
  }, {});

  if (subjects.length === 0) return <p className={styles.cardText}>No subjects for this level yet (School setup → Classes and subjects).</p>;

  return (
    <form action={action} className={styles.form}>
      <input type="hidden" name="pupilId" value={pupilId} />
      <div className={styles.checkGrid}>
        {subjects.map((s) => (
          <Checkbox key={s.id} label={s.name} name="subjectId" value={s.id} defaultChecked={s.taken} disabled={!canEdit} />
        ))}
      </div>
      {state.error && (
        <p className={styles.error} role="alert">
          {state.error}
        </p>
      )}
      {canEdit && (
        <div className={styles.formActions}>
          <Button type="submit" variant="secondary" disabled={pending}>
            {pending ? "Saving…" : "Save subjects"}
          </Button>
        </div>
      )}
    </form>
  );
}
