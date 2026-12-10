"use client";
// Import questions (Figma Q09 2082:902, phone Q09.m 2082:1107): 1 Upload → 2 Check rows →
// 3 Imported. Nothing is saved until "Import". Bad rows are listed with their spreadsheet
// row number and can be downloaded with a "problem" column, fixed in Excel and uploaded again.
import { useActionState } from "react";
import { AlertBanner } from "@/components/AlertBanner/AlertBanner";
import { Button } from "@/components/Button/Button";
import { ButtonLink } from "@/components/Button/ButtonLink";
import { PageHeader } from "@/components/PageHeader/PageHeader";
import { StatCard } from "@/components/StatCard/StatCard";
import { StatusChip } from "@/components/StatusChip/StatusChip";
import { Table } from "@/components/Table/Table";
import { checkImportAction, runImportAction, type ImportState } from "../actions";
import type { RowResult } from "../import";
import styles from "./practice.module.css";

function downloadCsv(name: string, csv: string) {
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  URL.revokeObjectURL(url);
}

function result(row: RowResult) {
  if (row.status === "valid") return <StatusChip tone="success">Valid</StatusChip>;
  if (row.status === "duplicate") return <StatusChip tone="warning">Possible duplicate of #{row.duplicateOf}</StatusChip>;
  return <StatusChip tone="danger">Error: {row.problem}</StatusChip>;
}

export function ImportQuestions() {
  const [checked, check, checking] = useActionState<ImportState, FormData>(checkImportAction, {});
  const [imported, runImport, importing] = useActionState<ImportState, FormData>(runImportAction, {});
  const report = checked.check;
  const done = imported.result;
  const step = done ? 3 : report ? 2 : 1;
  // Errors first, so nothing to fix hides below hundreds of valid rows.
  const rows = report ? [...report.rows.filter((r) => r.status !== "valid"), ...report.rows.filter((r) => r.status === "valid")].slice(0, 200) : [];

  return (
    <div className={styles.page}>
      <PageHeader
        title="Import questions"
        subtitle={step === 1 ? "Step 1 of 3. Upload a CSV file made from the template." : step === 2 ? "Step 2 of 3. Check rows before anything is saved." : "Step 3 of 3. Done."}
        actions={<ButtonLink href="/practice/team/import/template" variant="secondary" prefetch={false} download>Download template</ButtonLink>}
      />

      {done ? (
        <section className={styles.card} aria-live="polite">
          <h2 className={styles.cardTitle}>Imported batch {done.number}: {done.imported} questions</h2>
          <p className={styles.muted}>
            They are In review: nothing goes live until an editor checks it.
            {done.duplicates > 0 && ` ${done.duplicates} possible duplicates are marked in the bank.`}
            {done.errors > 0 && ` ${done.errors} rows with errors were skipped.`}
          </p>
          <div className={styles.row}>
            {done.errorReport && <Button variant="secondary" onClick={() => downloadCsv("questions-not-imported.csv", done.errorReport)}>Download rows not imported</Button>}
            <ButtonLink href="/practice/team/questions?status=in_review">Review them</ButtonLink>
          </div>
        </section>
      ) : report ? (
        <>
          <div className={styles.tiles}>
            <StatCard label="Rows read" value={String(report.total)} delta={checked.fileName} deltaTone="neutral" />
            <StatCard label="Valid" value={String(report.valid)} delta="Ready to import" />
            <StatCard label="Possible duplicates" value={String(report.duplicates)} delta="Held for review" deltaTone="neutral" />
            <StatCard label="Errors" value={String(report.errors)} delta="Skipped" deltaTone={report.errors ? "danger" : "neutral"} />
          </div>
          {report.duplicates > 0 && (
            <AlertBanner tone="warning" title={`${report.duplicates} possible duplicates will be held`}>
              They are imported In review and marked, so an editor decides whether to keep each one.
            </AlertBanner>
          )}
          <Table
            caption="Rows checked"
            columns={[
              { key: "row", header: "Row", width: 70 },
              { key: "stem", header: "Question" },
              { key: "subject", header: "Subject", width: 150 },
              { key: "answer", header: "Answer key", width: 110 },
              { key: "status", header: "Result", width: 280 },
            ]}
            rows={rows}
            rowKey={(r) => String(r.row)}
            render={{ stem: (r) => <span className={styles.stemCell}>{r.stem || "—"}</span>, status: result }}
          />
          {report.rows.length > rows.length && <p className={styles.muted}>Showing {rows.length} of {report.rows.length} rows: every error, then the first valid ones.</p>}
          {imported.error && <p className={styles.error} role="alert">{imported.error}</p>}
          <div className={styles.row}>
            {report.errorReport && <Button variant="secondary" onClick={() => downloadCsv("questions-with-errors.csv", report.errorReport)}>Download rows with errors</Button>}
            <form action={runImport}>
              <input type="hidden" name="csv" value={checked.csv ?? ""} />
              <input type="hidden" name="fileName" value={checked.fileName ?? ""} />
              <Button type="submit" disabled={importing || report.valid + report.duplicates === 0}>
                {importing ? "Importing…" : `Import ${report.valid + report.duplicates} questions`}
              </Button>
            </form>
          </div>
          <p className={styles.muted}>The batch is recorded with your name. Imported questions start as In review.</p>
        </>
      ) : null}

      {!done && (
        <form action={check} className={styles.card}>
          <label className={styles.dropZone}>
            <span className={styles.strong}>{report ? "Upload a corrected file" : "Choose a .csv file"}</span>
            <span className={styles.muted}>Up to 2,000 rows at a time. In Excel: File → Save as → CSV UTF-8.</span>
            <input type="file" name="file" accept=".csv,text/csv" required />
          </label>
          {checked.error && <p className={styles.error} role="alert">{checked.error}</p>}
          <div>
            <Button type="submit" variant={report ? "secondary" : "primary"} disabled={checking}>{checking ? "Checking…" : "Check rows"}</Button>
          </div>
        </form>
      )}
    </div>
  );
}
