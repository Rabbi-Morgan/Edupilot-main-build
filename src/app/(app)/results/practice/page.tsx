// /results/practice — Practice results (Figma A17.4 2103:822, phone A17.m4 2103:1369), S16.
// Mock exams pupils sat in Edupilot Practice, view only. Management sees every class; class
// teachers their class; subject teachers their subjects (src/features/mock-results/service.ts).
// Listed by name, never ranked.
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { ButtonLink } from "@/components/Button/ButtonLink";
import { PageHeader } from "@/components/PageHeader/PageHeader";
import { StatCard } from "@/components/StatCard/StatCard";
import { Table } from "@/components/Table/Table";
import { requireActor } from "@/features/auth/current-user";
import { listPracticeResults, mayViewPracticeResults, WEAK_TOPIC_PUPILS, type MockResultRow } from "@/features/mock-results/service";
import styles from "@/features/mock-results/ui/mock-results.module.css";
import { formatDay } from "@/lib/format";

export const metadata: Metadata = { title: "Practice results · Edupilot" };

export default async function PracticeResultsPage() {
  const actor = await requireActor();
  if (!mayViewPracticeResults(actor)) redirect("/no-access");
  const data = await listPracticeResults(actor);
  return (
    <div className={styles.page}>
      <PageHeader
        title="Practice results"
        subtitle="Mock exams pupils sat in Edupilot Practice. Listed by name, not ranked."
        actions={data.rows.length > 0 ? <ButtonLink href="/results/practice/export" variant="secondary" icon="download">Export</ButtonLink> : undefined}
      />
      <div className={styles.tiles}>
        <StatCard label="Exams sat" value={String(data.examsSat)} delta="Your classes" deltaTone="neutral" />
        <StatCard label="Average score" value={data.averagePercent === null ? "—" : `${data.averagePercent}%`} delta="Of these exams" deltaTone="neutral" />
        <StatCard label="Pupils active" value={String(data.pupilsActive)} delta="Sat at least one exam" deltaTone="neutral" />
        <StatCard label="Weak topics" value={String(data.weakTopics.length)} delta={`Seen in ${WEAK_TOPIC_PUPILS}+ pupils`} deltaTone="neutral" />
      </div>
      {data.weakTopics.length > 0 && (
        <div className={styles.card}>
          <p className={styles.name}>Weak topics in your classes</p>
          <p className={styles.note}>{data.weakTopics.join(", ")}</p>
        </div>
      )}
      <Table<MockResultRow, "exam">
        caption="Practice results"
        columns={[
          { key: "pupilName", header: "Pupil" },
          { key: "className", header: "Class", width: 110 },
          { key: "exam", header: "Exam" },
          { key: "satAt", header: "Date", width: 120 },
          { key: "percent", header: "Score", width: 110 },
          { key: "weakTopics", header: "Weak topics" },
        ]}
        rows={data.rows}
        rowKey={(r) => r.id}
        empty="No mock exams yet. Results show here when your pupils sit mock exams in Edupilot Practice."
        render={{
          pupilName: (r) => <span className={styles.name}>{r.pupilName}</span>,
          exam: (r) => (
            <>
              {r.subject}
              <span className={styles.note}>{r.examName} · {r.mockTitle}</span>
            </>
          ),
          satAt: (r) => formatDay(r.satAt.toISOString().slice(0, 10)),
          percent: (r) => (
            <>
              {r.percent}%
              <span className={styles.note}>
                {r.score} of {r.total}
                {r.tabLeaves > 0 ? ` · left the exam ${r.tabLeaves}×` : ""}
              </span>
            </>
          ),
          weakTopics: (r) => (r.weakTopics.length ? r.weakTopics.join(", ") : "—"),
        }}
      />
    </div>
  );
}
