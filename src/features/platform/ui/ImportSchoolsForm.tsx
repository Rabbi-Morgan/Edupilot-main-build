"use client";
// Figma P01.9 Import schools: choose an XLSX or CSV file, see every row checked, then import the
// valid rows. Import sends the same file again; the server checks it again before saving.
import { useActionState, useRef } from "react";
import { AlertBanner } from "@/components/AlertBanner/AlertBanner";
import { Button } from "@/components/Button/Button";
import { ButtonLink } from "@/components/Button/ButtonLink";
import { PageHeader } from "@/components/PageHeader/PageHeader";
import { StatusChip } from "@/components/StatusChip/StatusChip";
import { importSchoolsAction, type ImportSchoolsState } from "../actions";
import styles from "./console.module.css";

export function ImportSchoolsForm() {
  const [state, run, pending] = useActionState<ImportSchoolsState, FormData>(importSchoolsAction, {});
  const formRef = useRef<HTMLFormElement>(null);
  const valid = state.rows?.filter((r) => r.problems.length === 0).length ?? 0;
  const checked = Boolean(state.rows) && !state.added;

  return (
    <form ref={formRef} action={run} className={styles.page}>
      <PageHeader
        title="Import schools"
        subtitle="Create many schools from one file"
        actions={
          <div className={styles.row}>
            <ButtonLink href="/console/schools" variant="secondary">
              Cancel
            </ButtonLink>
            {checked ? (
              <Button type="submit" name="intent" value="import" disabled={pending || valid === 0}>
                {pending ? "Importing…" : `Import ${valid} valid row${valid === 1 ? "" : "s"}`}
              </Button>
            ) : (
              <Button type="submit" name="intent" value="check" disabled={pending}>
                {pending ? "Checking…" : "Check file"}
              </Button>
            )}
          </div>
        }
      />
      <label className={styles.drop}>
        <span className={styles.dropTitle}>{state.fileName ?? "Choose the schools file"}</span>
        <span className={styles.muted}>
          {state.rows ? `${state.rows.length} rows checked. ` : ""}Columns: school name, ID prefix, web address, level, Administrator email (and
          Administrator name if you have it). XLSX or CSV.
        </span>
        <input
          type="file"
          name="file"
          accept=".xlsx,.csv"
          required
          onChange={() => formRef.current?.requestSubmit(formRef.current.querySelector<HTMLButtonElement>('button[value="check"]') ?? undefined)}
        />
      </label>
      <p className={styles.itemLine}>
        <a href="/console/schools/import/template" download>Download the schools template (XLSX)</a>. Each school gets its standard groups, and its
        Administrator an invitation, as with Add school. Licences for imported schools are added later.
      </p>
      {state.error && (
        <AlertBanner tone="danger" title={state.added ? "Some schools were not imported" : "The file was not checked"}>
          {state.error}
        </AlertBanner>
      )}
      {state.message && <AlertBanner tone="success" title={state.message}>{state.added?.join(", ")}</AlertBanner>}
      {state.rows && !state.added && (
        <div className={`${styles.card} ${styles.tableWrap}`}>
          <h2 className={`${styles.cardTitle} ${styles.cardBody}`}>Check results</h2>
          <table className={styles.table}>
            <thead>
              <tr>
                <th scope="col">Row</th>
                <th scope="col">School</th>
                <th scope="col" className={styles.hideOnPhone}>
                  Web address
                </th>
                <th scope="col" className={styles.hideOnPhone}>
                  Administrator email
                </th>
                <th scope="col">Result</th>
              </tr>
            </thead>
            <tbody>
              {state.rows.map((r) => (
                <tr key={r.row}>
                  <td>{r.row}</td>
                  <td>{r.name}</td>
                  <td className={styles.hideOnPhone}>{r.slug}</td>
                  <td className={styles.hideOnPhone}>{r.adminEmail}</td>
                  <td>
                    <StatusChip tone={r.problems.length ? "danger" : "success"}>{r.problems.length ? r.problems.join(", ") : "Valid"}</StatusChip>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </form>
  );
}
