// /practice/team/mocks — the mock builder (plan S16 "real-format mock builder"; Figma Q08's
// per-paper panel: questions, time, marking, option order). A paper is built from the live
// questions of one exam and subject, spread over its topics. It starts as a draft; Make live
// shows it to pupils who unlocked the exam. Marking is one mark each, no negative marking;
// question and option order are shuffled for each pupil.
import type { Metadata } from "next";
import { ActionForm } from "@/components/ActionForm/ActionForm";
import { AlertBanner } from "@/components/AlertBanner/AlertBanner";
import { Button } from "@/components/Button/Button";
import { Input } from "@/components/Input/Input";
import { PageHeader } from "@/components/PageHeader/PageHeader";
import { Select } from "@/components/Select/Select";
import { StatusChip } from "@/components/StatusChip/StatusChip";
import { Table } from "@/components/Table/Table";
import { listFormats } from "@/features/practice/catalogue";
import { buildMockAction, deleteMockAction, mockStatusAction } from "@/features/practice/mock-actions";
import { listMocks, liveSubjects, MAX_QUESTIONS, MIN_QUESTIONS, type MockRow } from "@/features/practice/mocks";
import { requireEditor } from "@/features/practice/session";
import styles from "@/features/practice/ui/practice.module.css";

export const metadata: Metadata = { title: "Mock exams · Edupilot Practice" };

export default async function TeamMocksPage({ searchParams }: PageProps<"/practice/team/mocks">) {
  const user = await requireEditor();
  const { error } = await searchParams;
  const [mocks, formats, subjects] = await Promise.all([listMocks(user), listFormats(), liveSubjects(user)]);
  return (
    <div className={styles.page}>
      <PageHeader title="Mock exams" subtitle="How each mock exam is built, timed and marked." />
      {typeof error === "string" && <AlertBanner tone="danger" title="Not changed">{error}</AlertBanner>}
      <div className={styles.builder}>
        <Table<MockRow, "actions">
          caption="Mock exams"
          columns={[
            { key: "title", header: "Mock" },
            { key: "questions", header: "Questions", width: 100, align: "right" },
            { key: "minutes", header: "Time", width: 90 },
            { key: "attempts", header: "Sat", width: 70, align: "right" },
            { key: "status", header: "Status", width: 90 },
            { key: "actions", header: "", width: 150 },
          ]}
          rows={mocks}
          rowKey={(m) => m.id}
          empty="No mock exams yet. Build the first one."
          render={{
            title: (m) => <span className={styles.stemCell}>{m.formatName} {m.subject} · {m.title}</span>,
            minutes: (m) => `${m.minutes} min`,
            status: (m) => <StatusChip tone={m.status === "live" ? "success" : "neutral"}>{m.status === "live" ? "Live" : "Draft"}</StatusChip>,
            actions: (m) => (
              <div className={styles.row}>
                <form action={mockStatusAction}>
                  <input type="hidden" name="id" value={m.id} />
                  <input type="hidden" name="status" value={m.status === "live" ? "draft" : "live"} />
                  <Button type="submit" size="sm" variant={m.status === "live" ? "secondary" : "primary"}>{m.status === "live" ? "Take off" : "Make live"}</Button>
                </form>
                {m.status === "draft" && (
                  <form action={deleteMockAction}>
                    <input type="hidden" name="id" value={m.id} />
                    <Button type="submit" size="sm" variant="ghost">Delete</Button>
                  </form>
                )}
              </div>
            ),
          }}
        />
        <section className={styles.card}>
          <h2 className={styles.cardTitle}>Build a mock</h2>
          <ActionForm action={buildMockAction} submitLabel="Build paper" pendingLabel="Building…" className={styles.formatGroup}>
            <Select label="Exam" name="formatId" options={formats.map((f) => ({ value: f.id, label: f.name }))} />
            <Input label="Subject" name="subject" list="live-subjects" placeholder="e.g. Mathematics" required />
            <datalist id="live-subjects">
              {[...new Set(subjects.map((s) => s.subject))].map((s) => (
                <option key={s} value={s} />
              ))}
            </datalist>
            <Input label="Name" name="title" placeholder="e.g. Mock 1" required />
            <Input label="Questions" name="questions" type="number" min={MIN_QUESTIONS} max={MAX_QUESTIONS} defaultValue={40} required />
            <Input label="Time (minutes)" name="minutes" type="number" min={1} max={240} defaultValue={60} required />
            <p className={styles.muted}>Marking: one mark each, no negative marking. Question and option order: shuffled for each pupil.</p>
            <div className={styles.explain}>
              <p className={styles.explainTitle}>Timer runs on our server</p>
              <p>Refreshing the page or losing signal does not reset the time.</p>
            </div>
          </ActionForm>
          <h3 className={styles.strong}>Live questions</h3>
          <ul className={styles.plainList}>
            {subjects.map((s) => (
              <li key={`${s.formatName}|${s.subject}`} className={styles.muted}>{s.formatName} {s.subject}: {s.live}</li>
            ))}
            {subjects.length === 0 && <li className={styles.muted}>No live questions yet.</li>}
          </ul>
        </section>
      </div>
    </div>
  );
}
