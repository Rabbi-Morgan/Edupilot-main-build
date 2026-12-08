"use client";
// Import pupils (Figma A05.3, 2042:524): 1 Upload file → 2 Check rows → 3 Confirm.
// Nothing is saved until "Import N ready rows". Rows with problems are listed with their
// spreadsheet row number and can be downloaded as a CSV with a "problem" column, fixed in
// Excel and uploaded again. Figma's per-row "Fix" button is not built: fixing happens in
// the file (docs/DESIGN-GAPS.md). Only CSV is accepted (owner's choice, S3).
import Link from "next/link";
import { useActionState } from "react";
import { Button } from "@/components/Button/Button";
import { ButtonLink } from "@/components/Button/ButtonLink";
import { Icon } from "@/components/Icon/Icon";
import { PageHeader } from "@/components/PageHeader/PageHeader";
import { StatusChip } from "@/components/StatusChip/StatusChip";
import { Table } from "@/components/Table/Table";
import { checkImportAction, runImportAction, type ImportState } from "../actions";
import styles from "./people.module.css";

function downloadCsv(name: string, csv: string) {
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  URL.revokeObjectURL(url);
}

function Steps({ current }: { current: 1 | 2 | 3 }) {
  const steps = ["Upload file", "Check rows", "Confirm"];
  return (
    <ol className={styles.steps} aria-label="Import steps">
      {steps.map((label, i) => {
        const n = i + 1;
        const cls = [styles.step, n === current && styles.stepCurrent, n < current && styles.stepDone].filter(Boolean).join(" ");
        return (
          <li key={label} className={cls} aria-current={n === current ? "step" : undefined}>
            <span className={styles.stepNumber}>{n < current ? <Icon name="check" size={14} /> : n}</span>
            {label}
          </li>
        );
      })}
    </ol>
  );
}

function ProblemTable({ rows }: { rows: { row: number; pupil: string; problem: string }[] }) {
  return (
    <Table
      caption="Rows to fix"
      columns={[
        { key: "row", header: "Row" },
        { key: "pupil", header: "Pupil" },
        { key: "problem", header: "Problem" },
      ]}
      rows={rows.slice(0, 100)}
      rowKey={(r) => String(r.row)}
      render={{ problem: (r) => <StatusChip tone="danger">{r.problem}</StatusChip> }}
    />
  );
}

export function ImportPupils() {
  const [checked, check, checking] = useActionState<ImportState, FormData>(checkImportAction, {});
  const [imported, runImport, importing] = useActionState<ImportState, FormData>(runImportAction, {});

  const result = imported.result;
  const report = checked.check;
  const current: 1 | 2 | 3 = result ? 3 : report ? 2 : 1;

  const uploadForm = (
    <form action={check} className={styles.form}>
      <label className={styles.dropZone}>
        <Icon name="download" size={24} />
        <span className={styles.personName}>Choose a .csv file</span>
        <span className={styles.muted}>Up to 2,000 rows at a time</span>
        <input type="file" name="file" accept=".csv,text/csv" required className={styles.muted} />
      </label>
      {checked.error && (
        <p className={styles.error} role="alert">
          {checked.error}
        </p>
      )}
      <div className={styles.formActions}>
        <Button type="submit" variant={report ? "secondary" : "primary"} disabled={checking}>
          {checking ? "Checking…" : "Check rows"}
        </Button>
      </div>
    </form>
  );

  return (
    <div className={styles.page}>
      <PageHeader
        title="Import pupils"
        subtitle="Add many pupils at once from a spreadsheet saved as CSV."
        actions={
          <ButtonLink href="/pupils/import/template" variant="secondary" prefetch={false} download>
            Download template
          </ButtonLink>
        }
      />
      <Steps current={current} />

      {result ? (
        <section className={styles.card} aria-live="polite">
          <h2 className={styles.cardTitle}>Imported {result.imported} pupils</h2>
          <p className={styles.cardText}>
            {result.newFamilies} new famil{result.newFamilies === 1 ? "y" : "ies"} with their own QR card.
            {result.duplicates.length > 0 && ` ${result.duplicates.length} already in the school were skipped.`}
            {result.problems.length > 0 && ` ${result.problems.length === 1 ? "1 row was" : `${result.problems.length} rows were`} not imported because of problems:`}
          </p>
          {result.problems.length > 0 && (
            <>
              <ProblemTable rows={result.problems} />
              <div className={styles.formActions}>
                <Button variant="secondary" onClick={() => downloadCsv("pupils-not-imported.csv", result.errorReport)}>
                  Download rows not imported
                </Button>
              </div>
            </>
          )}
          <div className={styles.formActions}>
            <ButtonLink href="/pupils">Go to pupils</ButtonLink>
            <ButtonLink href="/pupils/families" variant="secondary">
              Families and QR
            </ButtonLink>
          </div>
        </section>
      ) : report ? (
        <div className={styles.twoColumns}>
          <div className={styles.column}>
            <section className={styles.card}>
              <div>
                <h2 className={styles.cardTitle}>{checked.fileName}</h2>
                <p className={styles.cardText}>
                  Read {report.total} rows.
                  {report.problems.length > 0 ? ` Fix the ${report.problems.length === 1 ? "row" : `${report.problems.length} rows`} below in the file, or import without ${report.problems.length === 1 ? "it" : "them"}.` : " Every row is ready."}
                </p>
              </div>
              <div className={styles.stats}>
                <div className={`${styles.stat} ${styles.statGood}`}>
                  <p className={styles.statNumber}>{report.readyCount}</p>
                  <p className={styles.muted}>Ready to import</p>
                </div>
                <div className={`${styles.stat} ${report.problems.length ? styles.statBad : ""}`}>
                  <p className={styles.statNumber}>{report.problems.length}</p>
                  <p className={styles.muted}>Need fixing</p>
                </div>
                <div className={styles.stat}>
                  <p className={styles.statNumber}>{report.duplicates.length}</p>
                  <p className={styles.muted}>Duplicates</p>
                </div>
              </div>
            </section>
            {report.problems.length > 0 && (
              <>
                <ProblemTable rows={report.problems} />
                <div className={styles.formActions}>
                  <Button variant="secondary" onClick={() => downloadCsv("pupils-to-fix.csv", report.errorReport)}>
                    Download rows to fix
                  </Button>
                </div>
              </>
            )}
            {report.duplicates.length > 0 && (
              <p className={styles.muted}>
                Duplicates (already in the school, will be skipped): {report.duplicates.map((d) => `row ${d.row} ${d.pupil}`).join(", ")}.
              </p>
            )}
          </div>
          <section className={styles.card}>
            <h2 className={styles.cardTitle}>Upload a different file</h2>
            {uploadForm}
            <form action={runImport}>
              <input type="hidden" name="csv" value={checked.csv} />
              <input type="hidden" name="fileName" value={checked.fileName} />
              {imported.error && (
                <p className={styles.error} role="alert">
                  {imported.error}
                </p>
              )}
              <Button type="submit" disabled={importing || report.readyCount === 0}>
                {importing ? "Importing…" : `Import ${report.readyCount} ready rows`}
              </Button>
            </form>
          </section>
        </div>
      ) : (
        <section className={styles.card}>
          <h2 className={styles.cardTitle}>Upload file</h2>
          <p className={styles.cardText}>
            Start from the template. One row per pupil; class and arm must match School setup (e.g. &ldquo;Primary 5&rdquo; and
            &ldquo;A&rdquo;). Children whose guardian has the same phone number become one family with one QR card. In Excel, use
            File → Save as → CSV UTF-8.
          </p>
          {uploadForm}
          <p className={styles.muted}>
            Classes missing? <Link href="/setup/classes">Add them in School setup</Link> first.
          </p>
        </section>
      )}
    </div>
  );
}
