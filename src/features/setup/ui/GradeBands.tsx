"use client";
// Grade bands editor. Figma A07.6 (2120:1490) shows the table Grade / From / To / Remark
// with "Bands must cover 0 to 100 with no gaps or overlaps." The server checks that rule
// (checkBands in grading.ts); this form only collects the rows.
import { useActionState, useState } from "react";
import { Button } from "@/components/Button/Button";
import { saveGradeBandsAction, type SetupFormState } from "../actions";
import type { BandInput } from "../grading";
import styles from "./setup.module.css";
import { useDoneToast } from "./useDoneToast";

type Row = { key: number; grade: string; from: string; to: string; remark: string };

export function GradeBands({ bands }: { bands: BandInput[] }) {
  const [state, action, pending] = useActionState<SetupFormState, FormData>(saveGradeBandsAction, {});
  useDoneToast(state, "Grade bands saved");
  const [rows, setRows] = useState<Row[]>(() =>
    bands.map((b, i) => ({ key: i, grade: b.grade, from: String(b.minScore), to: String(b.maxScore), remark: b.remark })),
  );

  const addRow = () =>
    setRows((r) => [...r, { key: Math.max(0, ...r.map((x) => x.key)) + 1, grade: "", from: "", to: "", remark: "" }]);
  const removeRow = (key: number) => setRows((r) => r.filter((x) => x.key !== key));

  return (
    <section className={styles.card} aria-labelledby="bands-title">
      <div>
        <h2 id="bands-title" className={styles.cardTitle}>
          Grade bands
        </h2>
        <p className={styles.muted}>Bands must cover 0 to 100 with no gaps or overlaps.</p>
      </div>
      <form action={action} className={styles.form}>
        <table className={styles.editTable}>
          <thead>
            <tr>
              <th scope="col">Grade</th>
              <th scope="col">From</th>
              <th scope="col">To</th>
              <th scope="col">Remark</th>
              <th scope="col">
                <span className="visually-hidden">Remove</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row, i) => (
              <tr key={row.key}>
                <td className={styles.narrow}>
                  <input className={styles.cellInput} name="grade" defaultValue={row.grade} aria-label={`Grade, row ${i + 1}`} />
                </td>
                <td className={styles.narrow}>
                  <input className={styles.cellInput} name="from" inputMode="numeric" defaultValue={row.from} aria-label={`From, row ${i + 1}`} />
                </td>
                <td className={styles.narrow}>
                  <input className={styles.cellInput} name="to" inputMode="numeric" defaultValue={row.to} aria-label={`To, row ${i + 1}`} />
                </td>
                <td>
                  <input className={styles.cellInput} name="remark" defaultValue={row.remark} aria-label={`Remark, row ${i + 1}`} />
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
            {pending ? "Saving…" : "Save grade bands"}
          </Button>
          <Button variant="secondary" icon="plus" onClick={addRow}>
            Add band
          </Button>
        </div>
      </form>
    </section>
  );
}
