"use client";
// Import a calendar (plan S5; Figma A13 submenu "Import" has no frame, docs/DESIGN-GAPS.md).
// Same three steps as the pupil import (Figma A05.3): 1 Upload file → 2 Check events →
// 3 Confirm. Nothing is saved until "Import N events". Accepts the CSV template or an .ics
// file exported from Google Calendar, Outlook or Apple Calendar.
import { useActionState } from "react";
import { Button } from "@/components/Button/Button";
import { ButtonLink } from "@/components/Button/ButtonLink";
import { Icon } from "@/components/Icon/Icon";
import { PageHeader } from "@/components/PageHeader/PageHeader";
import { StatusChip } from "@/components/StatusChip/StatusChip";
import { Table } from "@/components/Table/Table";
import styles from "@/features/pupils/ui/people.module.css";
import { checkCalendarImportAction, runCalendarImportAction, type CalendarImportState } from "../actions";
import { shortDay, whenText } from "../month";
import { eventType } from "../types";

function downloadCsv(name: string, csv: string) {
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  URL.revokeObjectURL(url);
}

function Steps({ current }: { current: 1 | 2 | 3 }) {
  const steps = ["Upload file", "Check events", "Confirm"];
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

function ProblemTable({ rows, unit }: { rows: { row: number; title: string; problem: string }[]; unit: string }) {
  return (
    <Table
      caption="Events not imported"
      columns={[
        { key: "row", header: unit },
        { key: "title", header: "Event" },
        { key: "problem", header: "Problem" },
      ]}
      rows={rows.slice(0, 100)}
      rowKey={(r) => `${r.row}-${r.title}`}
      render={{ problem: (r) => <StatusChip tone="danger">{r.problem}</StatusChip> }}
    />
  );
}

export function ImportCalendar({ approvesOwn }: { approvesOwn: boolean }) {
  const [checked, check, checking] = useActionState<CalendarImportState, FormData>(checkCalendarImportAction, {});
  const [imported, runImport, importing] = useActionState<CalendarImportState, FormData>(runCalendarImportAction, {});
  const result = imported.result;
  const report = checked.check;
  const current: 1 | 2 | 3 = result ? 3 : report ? 2 : 1;
  // CSV problems are spreadsheet rows; ICS problems are the nth event in the file.
  const unit = report?.format === "ics" ? "Event no." : "Row";

  const uploadForm = (
    <form action={check} className={styles.form}>
      <label className={styles.dropZone}>
        <Icon name="calendar" size={24} />
        <span className={styles.personName}>Choose a .csv or .ics file</span>
        <span className={styles.muted}>Up to 1,000 events at a time</span>
        <input type="file" name="file" accept=".csv,.ics,text/csv,text/calendar" required className={styles.muted} />
      </label>
      {checked.error && (
        <p className={styles.error} role="alert">
          {checked.error}
        </p>
      )}
      <div className={styles.formActions}>
        <Button type="submit" variant={report ? "secondary" : "primary"} disabled={checking}>
          {checking ? "Checking…" : "Check events"}
        </Button>
      </div>
    </form>
  );

  return (
    <div className={styles.page}>
      <PageHeader
        title="Import calendar"
        subtitle="Load a term or a whole session at once."
        actions={
          <ButtonLink href="/calendar/import/template" variant="secondary" prefetch={false} download>
            Download template
          </ButtonLink>
        }
      />
      <Steps current={current} />

      {result ? (
        <section className={styles.card} aria-live="polite">
          <h2 className={styles.cardTitle}>Imported {result.imported === 1 ? "1 event" : `${result.imported} events`}</h2>
          <p className={styles.cardText}>
            {result.approved
              ? "They are approved: staff and parents can see them."
              : "They wait in the Approval queue. Parents see them once management approves them."}
            {result.duplicates.length > 0 && ` ${result.duplicates.length} already in the calendar were skipped.`}
            {result.problems.length > 0 && ` ${result.problems.length === 1 ? "1 was" : `${result.problems.length} were`} not imported:`}
          </p>
          {result.problems.length > 0 && (
            <>
              <ProblemTable rows={result.problems} unit={unit} />
              {result.errorReport && (
                <div className={styles.formActions}>
                  <Button variant="secondary" onClick={() => downloadCsv("events-not-imported.csv", result.errorReport)}>
                    Download rows not imported
                  </Button>
                </div>
              )}
            </>
          )}
          <div className={styles.formActions}>
            <ButtonLink href="/calendar">Go to the calendar</ButtonLink>
            {!result.approved && (
              <ButtonLink href="/calendar/approval" variant="secondary">
                Approval queue
              </ButtonLink>
            )}
          </div>
        </section>
      ) : report ? (
        <div className={styles.twoColumns}>
          <div className={styles.column}>
            <section className={styles.card}>
              <div>
                <h2 className={styles.cardTitle}>{checked.fileName}</h2>
                <p className={styles.cardText}>
                  Read {report.total} {report.total === 1 ? "event" : "events"}.
                  {report.problems.length > 0 ? " The ones below cannot be imported; fix them in the file, or import without them." : " Every event is ready."}
                  {report.repeating > 0 && ` ${report.repeating} repeating ${report.repeating === 1 ? "event is" : "events are"} imported on their first date only.`}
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
                  <p className={styles.muted}>Already in calendar</p>
                </div>
              </div>
            </section>
            {report.problems.length > 0 && (
              <>
                <ProblemTable rows={report.problems} unit={unit} />
                {report.errorReport && (
                  <div className={styles.formActions}>
                    <Button variant="secondary" onClick={() => downloadCsv("events-to-fix.csv", report.errorReport)}>
                      Download rows to fix
                    </Button>
                  </div>
                )}
              </>
            )}
            {report.preview.length > 0 && (
              <Table
                caption={report.readyCount > report.preview.length ? `First ${report.preview.length} of ${report.readyCount} events` : "Events to import"}
                columns={[
                  { key: "startsOn", header: "Date" },
                  { key: "title", header: "Event" },
                  { key: "type", header: "Type" },
                  { key: "when", header: "When" },
                ]}
                rows={report.preview}
                rowKey={(r) => `${r.row}`}
                render={{
                  startsOn: (r) => shortDay(r.startsOn),
                  type: (r) => <StatusChip tone={eventType(r.type).tone}>{eventType(r.type).short}</StatusChip>,
                  when: (r) => whenText(r),
                }}
              />
            )}
          </div>
          <section className={styles.card}>
            <h2 className={styles.cardTitle}>Upload a different file</h2>
            {uploadForm}
            <form action={runImport} className={styles.form}>
              <input type="hidden" name="text" value={checked.text} />
              <input type="hidden" name="fileName" value={checked.fileName} />
              {imported.error && (
                <p className={styles.error} role="alert">
                  {imported.error}
                </p>
              )}
              <p className={styles.muted}>
                {approvesOwn ? "You approve calendar events, so these are approved on import." : "They go to the Approval queue first."}
              </p>
              <Button type="submit" disabled={importing || report.readyCount === 0}>
                {importing ? "Importing…" : `Import ${report.readyCount} ${report.readyCount === 1 ? "event" : "events"}`}
              </Button>
            </form>
          </section>
        </div>
      ) : (
        <section className={styles.card}>
          <h2 className={styles.cardTitle}>Upload file</h2>
          <p className={styles.cardText}>
            Two ways: fill in the CSV template (one row per event; a PDF calendar is typed in once), or export your
            calendar from Google Calendar, Outlook or Apple Calendar as an .ics file. Types are School event, Exam or
            results, Fees, Holiday and Activity. Holidays close the school for attendance.
          </p>
          {uploadForm}
        </section>
      )}
    </div>
  );
}
