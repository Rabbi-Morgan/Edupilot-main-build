"use client";
// Import past results (Figma A18.3 Upload, A18.5 Preview and commit): 1 Upload file →
// 2 Check rows → 3 Import. Nothing is saved until "Import N results". Same steps and look as
// Import pupils (S3). Figma's column matching step (A18.4) is not built: the file uses the
// template's column names (docs/DESIGN-GAPS.md).
import Link from "next/link";
import { useActionState } from "react";
import { Button } from "@/components/Button/Button";
import { ButtonLink } from "@/components/Button/ButtonLink";
import { Icon } from "@/components/Icon/Icon";
import { PageHeader } from "@/components/PageHeader/PageHeader";
import { StatusChip } from "@/components/StatusChip/StatusChip";
import { Table } from "@/components/Table/Table";
import styles from "@/features/pupils/ui/people.module.css";
import { checkHistoryAction, runHistoryAction, type HistoryImportState } from "../actions";

function downloadCsv(name: string, csv: string) {
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  URL.revokeObjectURL(url);
}

function Steps({ current }: { current: 1 | 2 | 3 }) {
  return (
    <ol className={styles.steps} aria-label="Import steps">
      {["Upload file", "Check rows", "Import"].map((label, i) => {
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

export function ImportHistory() {
  const [checked, check, checking] = useActionState<HistoryImportState, FormData>(checkHistoryAction, {});
  const [imported, runImport, importing] = useActionState<HistoryImportState, FormData>(runHistoryAction, {});
  const result = imported.result;
  const report = checked.check;
  const current: 1 | 2 | 3 = result ? 3 : report ? 2 : 1;

  const uploadForm = (
    <form action={check} className={styles.form}>
      <label className={styles.dropZone}>
        <Icon name="download" size={24} />
        <span className={styles.personName}>Choose a .csv file</span>
        <span className={styles.muted}>Up to 20,000 rows and 2 MB: one session per file works well</span>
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
        title="Import past results"
        subtitle="Results from earlier sessions, from your old spreadsheets saved as CSV."
        actions={
          <ButtonLink href="/data/import/template" variant="secondary" prefetch={false} download>
            Download template
          </ButtonLink>
        }
      />
      <Steps current={current} />

      {result ? (
        <section className={styles.card} aria-live="polite">
          <h2 className={styles.cardTitle}>Imported {result.imported.toLocaleString("en-GB")} past results</h2>
          <p className={styles.cardText}>
            They show on each pupil&rsquo;s record under Past results.
            {result.duplicateCount > 0 && ` ${result.duplicateCount} already imported were skipped.`}
            {result.problemCount > 0 && ` ${result.problemCount} rows with problems were not imported.`}
          </p>
          <div className={styles.formActions}>
            {result.problemCount > 0 && (
              <Button variant="secondary" onClick={() => downloadCsv("past-results-not-imported.csv", result.errorReport)}>
                Download rows not imported
              </Button>
            )}
            <ButtonLink href="/data/imports">Import history</ButtonLink>
          </div>
        </section>
      ) : report ? (
        <div className={styles.twoColumns}>
          <div className={styles.column}>
            <section className={styles.card}>
              <div>
                <h2 className={styles.cardTitle}>{checked.fileName}</h2>
                <p className={styles.cardText}>
                  Read {report.total.toLocaleString("en-GB")} rows{report.sessions.length > 0 && ` for ${report.sessions.join(", ")}`}.
                  {report.problemCount > 0 ? " Fix the rows below in the file, or import without them." : " Every row is ready."}
                </p>
              </div>
              <div className={styles.stats}>
                <div className={`${styles.stat} ${styles.statGood}`}>
                  <p className={styles.statNumber}>{report.readyCount.toLocaleString("en-GB")}</p>
                  <p className={styles.muted}>Ready to import</p>
                </div>
                <div className={`${styles.stat} ${report.problemCount ? styles.statBad : ""}`}>
                  <p className={styles.statNumber}>{report.problemCount}</p>
                  <p className={styles.muted}>Need fixing</p>
                </div>
                <div className={styles.stat}>
                  <p className={styles.statNumber}>{report.duplicateCount}</p>
                  <p className={styles.muted}>Already imported</p>
                </div>
              </div>
            </section>
            {report.problemCount > 0 && (
              <>
                <ProblemTable rows={report.problems} />
                <div className={styles.formActions}>
                  <Button variant="secondary" onClick={() => downloadCsv("past-results-to-fix.csv", report.errorReport)}>
                    Download rows to fix
                  </Button>
                </div>
              </>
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
                {importing ? "Importing…" : `Import ${report.readyCount.toLocaleString("en-GB")} results`}
              </Button>
            </form>
          </section>
        </div>
      ) : (
        <section className={styles.card}>
          <h2 className={styles.cardTitle}>Upload file</h2>
          <p className={styles.cardText}>
            One row per pupil, term and subject. Pupils are matched by admission number, so import pupils first (pupils who have left
            can be added and withdrawn). Session is written like 2022/23, term as 1, 2 or 3, and score out of 100; a grade or comment
            alone is fine for early years. In Excel, use File → Save as → CSV UTF-8.
          </p>
          {uploadForm}
          <p className={styles.muted}>
            Every import can be undone from <Link href="/data/imports">Import history</Link>.
          </p>
        </section>
      )}
    </div>
  );
}
