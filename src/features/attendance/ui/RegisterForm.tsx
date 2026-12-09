"use client";
// The class register table (Figma A06.7): one tick per pupil for the half of the day shown.
// Gate scans arrive already ticked. "Save draft" keeps the ticks; "Confirm register" also
// confirms the day, after which changes go through Administration (corrections).
import { startTransition, useActionState, type FormEvent } from "react";
import { Button } from "@/components/Button/Button";
import { Checkbox } from "@/components/Checkbox/Checkbox";
import { StatusChip } from "@/components/StatusChip/StatusChip";
import { Table } from "@/components/Table/Table";
import styles from "@/features/pupils/ui/people.module.css";
import { saveRegisterAction, type AttendanceFormState } from "../actions";
import type { Part, RegisterRow } from "../register";
import own from "./attendance.module.css";

type Props = { armId: string; part: Part; rows: RegisterRow[]; editable: boolean };

export function RegisterForm({ armId, part, rows, editable }: Props) {
  const [state, action, pending] = useActionState<AttendanceFormState, FormData>(saveRegisterAction, {});
  // Submitted by hand (not <form action>) because React clears a form after its action runs:
  // when a save is refused, the teacher's ticks would be lost.
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget, (event.nativeEvent as SubmitEvent).submitter);
    startTransition(() => action(data));
  }
  const ticked = rows.filter((r) => r[part]).length;
  const late = rows.filter((r) => r.late).length;
  const half = rows.filter((r) => r.state === "morning" || r.state === "afternoon").length;

  return (
    <form onSubmit={submit} className={styles.form}>
      <input type="hidden" name="armId" value={armId} />
      <input type="hidden" name="part" value={part} />
      {state.error && (
        <p className={styles.error} role="alert">
          {state.error}
        </p>
      )}
      <Table
        caption={`Class register, ${part}`}
        columns={[
          { key: "name", header: "Pupil" },
          { key: "scan", header: "Gate scan", width: 120 },
          { key: "present", header: "Present", width: 100 },
          { key: "note", header: "Note", width: 220 },
        ]}
        rows={rows}
        rowKey={(r) => r.id}
        render={{
          scan: (r) => (r.scan ? <span className={own.mono}>{r.scan}</span> : "No scan"),
          present: (r) => (
            <Checkbox
              label={`${r.name} present`}
              hideLabel
              name="present"
              value={r.id}
              defaultChecked={r[part]}
              disabled={!editable}
            />
          ),
          note: (r) => (
            <span className={styles.chips}>
              {r.late && <StatusChip tone="warning">Late</StatusChip>}
              {(r.state === "morning" || r.state === "afternoon") && <StatusChip tone="info">Half day · 0.5</StatusChip>}
            </span>
          ),
        }}
        empty="No pupils are in this class."
      />
      <p className={own.footnote}>
        {ticked} of {rows.length} pupils ticked present this {part} · {late} late · {half} half day.
      </p>
      {editable && rows.length > 0 && (
        <div className={styles.formActions}>
          <Button type="submit" name="intent" value="save" variant="secondary" disabled={pending}>
            Save draft
          </Button>
          <Button type="submit" name="intent" value="confirm" disabled={pending}>
            {pending ? "Saving…" : "Confirm register"}
          </Button>
        </div>
      )}
    </form>
  );
}
