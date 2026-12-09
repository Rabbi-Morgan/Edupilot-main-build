"use client";
// The score sheet (Figma A07.1) and the early-years rubric sheet (A07.19): one row per pupil.
// Scored levels: a box per component, then Total, Grade and the subject comment (Figma puts the
// subject comment on a separate Comments page; here it is on the same row, DESIGN-GAPS).
// Totals and grades update as you type with the same sums the server uses (calc.ts).
import { startTransition, useActionState, useState, type FormEvent } from "react";
import { Button } from "@/components/Button/Button";
import { StatusChip, type ChipTone } from "@/components/StatusChip/StatusChip";
import type { SchemeBand, SchemeComponent } from "@/db/schema";
import styles from "@/features/pupils/ui/people.module.css";
import { saveSheetAction, type ResultsFormState } from "../actions";
import { averageOf, bandFor, isMark, totalOf } from "../calc";
import type { SheetRow } from "../sheets";
import own from "./results.module.css";

type Props = {
  armId: string;
  subjectId: string;
  components: SchemeComponent[];
  bands: SchemeBand[];
  passMark: number;
  rubric: { position: number; label: string }[];
  rows: SheetRow[];
  editable: boolean;
  canSubmit: boolean;
};

// Grade chip colour (Figma A07.1): top band green, second blue, below the pass mark red, others amber.
export function gradeTone(grade: string, total: number | null, bands: SchemeBand[], passMark: number): ChipTone {
  if (total === null) return "neutral";
  if (total < passMark) return "danger";
  const index = bands.findIndex((b) => b.grade === grade);
  return index === 0 ? "success" : index === 1 ? "info" : "warning";
}

type Marks = Record<string, Record<string, string>>;

export function SheetForm({ armId, subjectId, components, bands, passMark, rubric, rows, editable, canSubmit }: Props) {
  const [state, action, pending] = useActionState<ResultsFormState, FormData>(saveSheetAction, {});
  const [marks, setMarks] = useState<Marks>(() =>
    Object.fromEntries(rows.map((r) => [r.pupilId, Object.fromEntries(components.map((c) => [c.key, r.marks[c.key]?.toString() ?? ""]))])),
  );
  const rubricMode = rubric.length > 0;

  // Submitted by hand (not <form action>) so a refused save keeps what was typed.
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget, (event.nativeEvent as SubmitEvent).submitter);
    startTransition(() => action(data));
  }

  const totals = rows.map((r) => {
    const numbers: Record<string, number> = {};
    for (const c of components) {
      const text = marks[r.pupilId]?.[c.key] ?? "";
      if (text.trim() !== "" && isMark(Number(text), c.max)) numbers[c.key] = Number(text);
    }
    return totalOf(numbers, components);
  });
  const average = averageOf(totals);
  const scored = rubricMode ? rows.filter((r) => r.rubricLevel !== null).length : totals.filter((t) => t !== null).length;

  return (
    <form onSubmit={submit} className={styles.form}>
      <input type="hidden" name="armId" value={armId} />
      <input type="hidden" name="subjectId" value={subjectId} />
      {state.error && (
        <p className={styles.error} role="alert">
          {state.error}
        </p>
      )}
      <div className={own.gridWrap}>
        <table className={own.grid}>
          <caption className="visually-hidden">{rubricMode ? "Rubric levels and comments" : "Scores"}</caption>
          <thead>
            <tr>
              <th scope="col">Pupil</th>
              {rubricMode ? (
                <th scope="col">Level</th>
              ) : (
                <>
                  {components.map((c) => (
                    <th key={c.key} scope="col" className={own.center}>
                      {c.name} ({c.max})
                    </th>
                  ))}
                  <th scope="col">Total (100)</th>
                  <th scope="col">Grade</th>
                </>
              )}
              <th scope="col">{rubricMode ? "Comment" : "Subject comment"}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => {
              const total = totals[i];
              const band = bandFor(total, bands);
              return (
                <tr key={r.pupilId}>
                  <td className={own.pupil}>
                    <input type="hidden" name="pupil" value={r.pupilId} />
                    {r.name}
                  </td>
                  {rubricMode ? (
                    <td>
                      {editable ? (
                        <select
                          className={own.levelSelect}
                          name={`level.${r.pupilId}`}
                          defaultValue={r.rubricLevel?.toString() ?? ""}
                          aria-label={`${r.name} level`}
                        >
                          <option value="">Choose…</option>
                          {rubric.map((l) => (
                            <option key={l.position} value={l.position}>
                              {l.label}
                            </option>
                          ))}
                        </select>
                      ) : (
                        <StatusChip>{rubric.find((l) => l.position === r.rubricLevel)?.label ?? "Not set"}</StatusChip>
                      )}
                    </td>
                  ) : (
                    <>
                      {components.map((c) => {
                        const text = marks[r.pupilId]?.[c.key] ?? "";
                        const bad = text.trim() !== "" && !isMark(Number(text), c.max);
                        return (
                          <td key={c.key} className={own.center}>
                            {editable ? (
                              <input
                                className={own.markInput}
                                name={`mark.${r.pupilId}.${c.key}`}
                                inputMode="decimal"
                                value={text}
                                aria-label={`${r.name} ${c.name} out of ${c.max}`}
                                aria-invalid={bad}
                                onChange={(e) =>
                                  setMarks((m) => ({ ...m, [r.pupilId]: { ...m[r.pupilId], [c.key]: e.target.value } }))
                                }
                              />
                            ) : (
                              <span>{text || "–"}</span>
                            )}
                          </td>
                        );
                      })}
                      <td className={own.total}>{total ?? "–"}</td>
                      <td>{band ? <StatusChip tone={gradeTone(band.grade, total, bands, passMark)}>{band.grade}</StatusChip> : "–"}</td>
                    </>
                  )}
                  <td>
                    {editable ? (
                      <input
                        className={own.textInput}
                        name={`comment.${r.pupilId}`}
                        defaultValue={r.comment}
                        maxLength={300}
                        aria-label={`${r.name} comment`}
                      />
                    ) : (
                      <p className={own.readText}>{r.comment || "–"}</p>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className={own.footer}>
        {scored} of {rows.length} pupils {rubricMode ? "with a level" : "scored"}
        {!rubricMode && average !== null && ` · Class average ${average}`}
      </p>
      {editable && rows.length > 0 && (
        <div className={own.actions}>
          <Button type="submit" name="intent" value="save" variant="secondary" disabled={pending}>
            {pending ? "Saving…" : canSubmit ? "Save draft" : "Save changes"}
          </Button>
          {canSubmit && (
            <Button type="submit" name="intent" value="submit" disabled={pending}>
              Submit for approval
            </Button>
          )}
        </div>
      )}
    </form>
  );
}
