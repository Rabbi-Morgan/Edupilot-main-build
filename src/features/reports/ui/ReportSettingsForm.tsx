"use client";
// "Report card" settings of a level (owner's choice for S8): which Figma layout it prints and,
// for the landscape card, how subjects group (Literacy, Numeracy…) and which show a grade only.
// Figma has no frame for this (DESIGN-GAPS.md); it follows the scheme editor's table style.
import { startTransition, useActionState, type FormEvent } from "react";
import { Button } from "@/components/Button/Button";
import { Checkbox } from "@/components/Checkbox/Checkbox";
import people from "@/features/pupils/ui/people.module.css";
import setup from "@/features/setup/ui/setup.module.css";
import own from "@/features/results/ui/results.module.css";
import { saveReportSettingsAction, type ReportsFormState } from "../actions";
import type { SubjectDisplay } from "../layouts";

type Props = {
  level: string;
  layout: string;
  layouts: { key: string; label: string; hint: string }[];
  subjects: SubjectDisplay[];
};

export function ReportSettingsForm({ level, layout, layouts, subjects }: Props) {
  const [state, action, pending] = useActionState<ReportsFormState, FormData>(saveReportSettingsAction, {});

  // Keeps what was typed when the server refuses the save (React 19 resets form actions).
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    startTransition(() => action(data));
  }

  return (
    <form onSubmit={submit} className={people.form}>
      <input type="hidden" name="level" value={level} />
      <section className={people.card} aria-labelledby="report-title">
        <h2 id="report-title" className={own.sectionTitle}>
          Report card
        </h2>
        <fieldset className={setup.fieldset}>
          <legend className={setup.legend}>Layout</legend>
          {layouts.map((l) => (
            <label key={l.key} className={setup.themeCard}>
              <input type="radio" name="layout" value={l.key} defaultChecked={layout === l.key} />
              <span>
                <strong>{l.label}</strong>
                <br />
                <span className={people.muted}>{l.hint}</span>
              </span>
            </label>
          ))}
        </fieldset>
        <p className={people.muted}>
          Subject groups print together on the landscape card, with one remark and one bar in the chart. &quot;Grade only&quot;
          subjects show their grade and are left out of the pupil&apos;s average.
        </p>
        <table className={setup.editTable}>
          <thead>
            <tr>
              <th scope="col">Subject</th>
              <th scope="col">Group (e.g. Literacy)</th>
              <th scope="col">Grade only</th>
            </tr>
          </thead>
          <tbody>
            {subjects.map((s) => (
              <tr key={s.id}>
                <td>
                  <input type="hidden" name="subject" value={s.id} />
                  {s.name}
                </td>
                <td>
                  <input className={setup.cellInput} name={`group.${s.id}`} defaultValue={s.group} maxLength={30} aria-label={`${s.name} group`} />
                </td>
                <td>
                  <Checkbox label={`${s.name}: grade only`} hideLabel name={`gradeOnly.${s.id}`} defaultChecked={s.gradeOnly} />
                </td>
              </tr>
            ))}
            {subjects.length === 0 && (
              <tr>
                <td colSpan={3}>No subjects at this level yet (School setup → Classes and subjects).</td>
              </tr>
            )}
          </tbody>
        </table>
      </section>
      {state.error && (
        <p className={people.error} role="alert">
          {state.error}
        </p>
      )}
      <div className={own.actions}>
        <Button type="submit" disabled={pending}>
          {pending ? "Saving…" : "Save report card"}
        </Button>
      </div>
    </form>
  );
}
