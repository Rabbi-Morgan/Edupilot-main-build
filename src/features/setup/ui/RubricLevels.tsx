"use client";
// Early-years rubric scale editor. Figma A07.20 (2124:2402) shows the levels as chips
// (Emerging, Developing, Secure, Exceeding) with their meaning. Order is the order on the
// page: first is the lowest. Learning areas come with early-years reports in S7.
import { useActionState, useState } from "react";
import { Button } from "@/components/Button/Button";
import { StatusChip, type ChipTone } from "@/components/StatusChip/StatusChip";
import { saveRubricAction, type SetupFormState } from "../actions";
import type { RubricInput } from "../grading";
import styles from "./setup.module.css";
import { useDoneToast } from "./useDoneToast";

// Chip colours from A07.20, lowest to highest; extra levels repeat the top colour.
const TONES: ChipTone[] = ["danger", "warning", "success", "brand"];

type Row = { key: number; label: string; meaning: string };

export function RubricLevels({ levels }: { levels: RubricInput[] }) {
  const [state, action, pending] = useActionState<SetupFormState, FormData>(saveRubricAction, {});
  useDoneToast(state, "Rubric levels saved");
  const [rows, setRows] = useState<Row[]>(() => levels.map((l, i) => ({ key: i, ...l })));

  const addRow = () => setRows((r) => [...r, { key: Math.max(0, ...r.map((x) => x.key)) + 1, label: "", meaning: "" }]);
  const removeRow = (key: number) => setRows((r) => r.filter((x) => x.key !== key));

  return (
    <section className={styles.card} aria-labelledby="rubric-title">
      <div>
        <h2 id="rubric-title" className={styles.cardTitle}>
          Early-years rubric levels
        </h2>
        <p className={styles.muted}>Lowest first. Used instead of scores on early-years reports.</p>
      </div>
      <form action={action} className={styles.form}>
        <table className={styles.editTable}>
          <thead>
            <tr>
              <th scope="col">Level</th>
              <th scope="col">Meaning</th>
              <th scope="col">
                <span className="visually-hidden">Remove</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row, i) => (
              <tr key={row.key}>
                <td>
                  <div className={styles.chips}>
                    <StatusChip tone={TONES[Math.min(i, TONES.length - 1)]}>{i + 1}</StatusChip>
                    <input className={styles.cellInput} name="label" defaultValue={row.label} aria-label={`Level name, row ${i + 1}`} />
                  </div>
                </td>
                <td>
                  <input className={styles.cellInput} name="meaning" defaultValue={row.meaning} aria-label={`Meaning, row ${i + 1}`} />
                </td>
                <td>
                  <Button size="sm" variant="ghost" onClick={() => removeRow(row.key)} aria-label={`Remove row ${i + 1}`}>
                    Remove
                  </Button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {state.error && (
          <p className={styles.error} role="alert">
            {state.error}
          </p>
        )}
        <div className={styles.formActions}>
          <Button type="submit" disabled={pending}>
            {pending ? "Saving…" : "Save rubric levels"}
          </Button>
          <Button variant="secondary" icon="plus" onClick={addRow}>
            Add level
          </Button>
        </div>
      </form>
    </section>
  );
}
