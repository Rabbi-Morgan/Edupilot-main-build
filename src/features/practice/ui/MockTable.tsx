// The learner's mock exams as a table (Figma Q02 "Recent mock exams").
import { ButtonLink } from "@/components/Button/ButtonLink";
import { Table } from "@/components/Table/Table";
import { formatDateTime } from "@/lib/format";
import { percentOf } from "../mock-rules";
import type { AttemptRow } from "../results";
import styles from "./practice.module.css";

export function MockTable({ attempts }: { attempts: AttemptRow[] }) {
  return (
    <Table<AttemptRow, "date" | "time" | "open">
      caption="Mock exams"
      columns={[
        { key: "name", header: "Mock exam" },
        { key: "date", header: "Date", width: 170 },
        { key: "score", header: "Score", width: 140 },
        { key: "time", header: "Time used", width: 110 },
        { key: "open", header: "", width: 120 },
      ]}
      rows={attempts}
      rowKey={(a) => a.id}
      render={{
        name: (a) => <span className={styles.stemCell}>{a.name}</span>,
        date: (a) => (a.satAt ? formatDateTime(a.satAt) : "In progress"),
        score: (a) => (a.finished ? `${a.score} of ${a.total} · ${percentOf(a.score ?? 0, a.total)}%` : "—"),
        time: (a) => (a.minutesUsed ? `${a.minutesUsed} min` : "—"),
        open: (a) => (a.finished ? <ButtonLink href={`/practice/results/${a.id}`} variant="secondary" size="sm">Review</ButtonLink> : <ButtonLink href={`/practice/exam/${a.id}`} size="sm">Continue</ButtonLink>),
      }}
    />
  );
}
