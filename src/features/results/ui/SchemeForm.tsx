"use client";
// Scheme editor (Figma A07.5 components and max marks, A07.6 grade bands). "Display and layout"
// is report card work (S8). The server checks the rules (schemes.ts: components add up to 100,
// bands cover 0–100); this form shows the running total.
import { startTransition, useActionState, useState, type FormEvent } from "react";
import { Button } from "@/components/Button/Button";
import { ButtonLink } from "@/components/Button/ButtonLink";
import { Input } from "@/components/Input/Input";
import type { SchemeBand, SchemeComponent } from "@/db/schema";
import people from "@/features/pupils/ui/people.module.css";
import setup from "@/features/setup/ui/setup.module.css";
import { saveSchemeAction, type ResultsFormState } from "../actions";
import own from "./results.module.css";

type Props = { level: string; components: SchemeComponent[]; bands: SchemeBand[]; passMark: number };
type ComponentRow = { id: number; key: string; name: string; max: string };
type BandRow = { id: number; grade: string; from: string; to: string; remark: string };

export function SchemeForm({ level, components, bands, passMark }: Props) {
  const [state, action, pending] = useActionState<ResultsFormState, FormData>(saveSchemeAction, {});
  const [parts, setParts] = useState<ComponentRow[]>(() => components.map((c, i) => ({ id: i, key: c.key, name: c.name, max: String(c.max) })));
  const [rows, setRows] = useState<BandRow[]>(() =>
    bands.map((b, i) => ({ id: i, grade: b.grade, from: String(b.min), to: String(b.max), remark: b.remark })),
  );
  const nextId = (list: { id: number }[]) => Math.max(0, ...list.map((x) => x.id)) + 1;
  const total = parts.reduce((sum, p) => sum + (Number(p.max) || 0), 0);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    startTransition(() => action(data));
  }

  return (
    <form onSubmit={submit} className={people.form}>
      <input type="hidden" name="level" value={level} />
      <section className={people.card} aria-labelledby="components-title">
        <h2 id="components-title" className={own.sectionTitle}>
          Components and max marks
        </h2>
        <table className={setup.editTable}>
          <thead>
            <tr>
              <th scope="col">Order</th>
              <th scope="col">Component</th>
              <th scope="col">Max marks</th>
              <th scope="col">
                <span className="visually-hidden">Remove</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {parts.map((p, i) => (
              <tr key={p.id}>
                <td className={setup.narrow}>{i + 1}</td>
                <td>
                  <input type="hidden" name="componentKey" value={p.key} />
                  <input
                    className={setup.cellInput}
                    name="componentName"
                    value={p.name}
                    maxLength={20}
                    aria-label={`Component ${i + 1} name`}
                    onChange={(e) => setParts((list) => list.map((x) => (x.id === p.id ? { ...x, name: e.target.value } : x)))}
                  />
                </td>
                <td className={setup.narrow}>
                  <input
                    className={setup.cellInput}
                    name="componentMax"
                    inputMode="numeric"
                    value={p.max}
                    aria-label={`Component ${i + 1} max marks`}
                    onChange={(e) => setParts((list) => list.map((x) => (x.id === p.id ? { ...x, max: e.target.value } : x)))}
                  />
                </td>
                <td>
                  <Button size="sm" variant="ghost" onClick={() => setParts((list) => list.filter((x) => x.id !== p.id))} aria-label={`Remove component ${i + 1}`}>
                    Remove
                  </Button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className={`${own.totalLine} ${total === 100 ? own.totalOk : own.totalBad}`} role="status">
          Total {total} marks{total === 100 ? "" : " (must be 100)"}
        </p>
        <p className={people.muted}>The subject total is the sum of its components. Renaming a component keeps its marks.</p>
        <div>
          <Button variant="secondary" icon="plus" onClick={() => setParts((list) => [...list, { id: nextId(list), key: "", name: "", max: "" }])}>
            Add component
          </Button>
        </div>
        <div className={own.narrowField}>
          <Input label="Pass mark" name="passMark" inputMode="numeric" defaultValue={String(passMark)} />
        </div>
      </section>

      <section className={people.card} aria-labelledby="bands-title">
        <h2 id="bands-title" className={own.sectionTitle}>
          Grade bands
        </h2>
        <p className={people.muted}>Grades describe a pupil. They never rank pupils. Bands must cover 0 to 100 with no gaps or overlaps.</p>
        <table className={setup.editTable}>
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
              <tr key={row.id}>
                <td className={setup.narrow}>
                  <input className={setup.cellInput} name="grade" defaultValue={row.grade} aria-label={`Grade, row ${i + 1}`} />
                </td>
                <td className={setup.narrow}>
                  <input className={setup.cellInput} name="from" inputMode="numeric" defaultValue={row.from} aria-label={`From, row ${i + 1}`} />
                </td>
                <td className={setup.narrow}>
                  <input className={setup.cellInput} name="to" inputMode="numeric" defaultValue={row.to} aria-label={`To, row ${i + 1}`} />
                </td>
                <td>
                  <input className={setup.cellInput} name="remark" defaultValue={row.remark} aria-label={`Remark, row ${i + 1}`} />
                </td>
                <td>
                  <Button size="sm" variant="ghost" onClick={() => setRows((r) => r.filter((x) => x.id !== row.id))} aria-label={`Remove band ${i + 1}`}>
                    Remove
                  </Button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <div>
          <Button variant="secondary" icon="plus" onClick={() => setRows((r) => [...r, { id: nextId(r), grade: "", from: "", to: "", remark: "" }])}>
            Add band
          </Button>
        </div>
      </section>

      {state.error && (
        <p className={people.error} role="alert">
          {state.error}
        </p>
      )}
      <div className={own.actions}>
        <ButtonLink href="/results/schemes" variant="secondary">
          Cancel
        </ButtonLink>
        <Button type="submit" disabled={pending}>
          {pending ? "Saving…" : "Save scheme"}
        </Button>
      </div>
    </form>
  );
}
