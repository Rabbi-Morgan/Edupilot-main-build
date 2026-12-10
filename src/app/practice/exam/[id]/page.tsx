// /practice/exam/[id]?n= — sitting a mock exam (Figma Q04 2033:2, phone Q04.m 2081:239).
// One form: every button saves the answer on screen first (Previous, Next, a question number,
// Flag for review, Submit). The clock submits by itself at 0:00; the server's timer is the
// one that counts. A finished or timed-out attempt goes to its results.
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AlertBanner } from "@/components/AlertBanner/AlertBanner";
import { Icon } from "@/components/Icon/Icon";
import { StatusChip } from "@/components/StatusChip/StatusChip";
import { examView } from "@/features/practice/attempts";
import { examAction } from "@/features/practice/mock-actions";
import { LETTERS } from "@/features/practice/rules";
import { requirePracticeUser } from "@/features/practice/session";
import { ExamClock, SubmitExamButton } from "@/features/practice/ui/ExamClock";
import { MathText } from "@/features/practice/ui/MathText";
import styles from "@/features/practice/ui/practice.module.css";

export const metadata: Metadata = { title: "Mock exam · Edupilot Practice" };

const LEVEL: Record<string, string> = { easy: "Easy", medium: "Medium", hard: "Hard" };
const FORM_ID = "exam";

export default async function ExamPage({ params, searchParams }: PageProps<"/practice/exam/[id]">) {
  const user = await requirePracticeUser();
  const { id } = await params;
  const query = await searchParams;
  const n = typeof query.n === "string" ? Number(query.n) : 1;
  const error = typeof query.error === "string" ? query.error : "";
  const exam = await examView(user, id, n).catch(() => null);
  if (!exam) redirect("/practice/mocks");
  if (exam.finished) redirect(`/practice/results/${id}`);
  const q = exam.question;
  const chosen = Array.isArray(q.chosen) ? q.chosen : [];
  const last = exam.position === exam.total;

  return (
    <div className={styles.shell}>
      <header className={styles.examTop}>
        <span className={styles.examBadge} aria-hidden="true"><Icon name="cap" size={20} /></span>
        <div className={styles.examName}>
          <p className={styles.strong}>{exam.name}</p>
          <p className={styles.muted}>Mock exam · {exam.total} questions · {exam.minutes} minutes</p>
        </div>
        <ExamClock attemptId={exam.attemptId} secondsLeft={exam.secondsLeft} formId={FORM_ID} leaves={exam.tabLeaves} />
        <span className={styles.timerNote}>Timer runs on our server</span>
      </header>

      <form id={FORM_ID} action={examAction} className={styles.exam}>
        <input type="hidden" name="attemptId" value={exam.attemptId} />
        <input type="hidden" name="questionId" value={q.id} />
        <input type="hidden" name="type" value={q.type} />
        <input type="hidden" name="position" value={exam.position} />
        <input type="hidden" name="flagged" value={q.flagged ? "1" : "0"} />
        {/* The first button is the one Enter presses: it only saves, so Enter never submits the exam. */}
        <button type="submit" name="go" value={exam.position} hidden tabIndex={-1} />

        <section className={styles.card} aria-labelledby="exam-stem">
          <div className={styles.row}>
            <StatusChip tone="brand">Question {exam.position} of {exam.total}</StatusChip>
            <StatusChip>{q.topic} · {LEVEL[q.level] ?? q.level}</StatusChip>
            {q.flagged && <StatusChip tone="warning">Flagged for review</StatusChip>}
          </div>
          {error && <AlertBanner tone="danger" title="Not saved">{error}</AlertBanner>}
          {q.passage && (
            <div className={styles.passage}>
              <p className={styles.strong}>{q.passage.title}</p>
              <MathText text={q.passage.body} />
            </div>
          )}
          <h1 id="exam-stem" className={styles.examStem}><MathText text={q.stem} /></h1>
          {/* eslint-disable-next-line @next/next/no-img-element -- a diagram from our own route, at most 300 KB */}
          {q.hasImage && <img src={`/practice/image/${q.id}`} alt="Diagram for this question" className={styles.diagram} />}
          {q.type === "fill_in" ? (
            <label className={styles.field}>
              Your answer
              <input name="typed" className={styles.typed} autoComplete="off" defaultValue={typeof q.chosen === "string" ? q.chosen : ""} />
            </label>
          ) : (
            <fieldset className={styles.options}>
              <legend className={styles.muted}>{q.type === "multiple" ? "Choose every right answer." : "Choose one answer."}</legend>
              {q.options.map((option, i) => (
                <label key={i} className={styles.option}>
                  <input type={q.type === "multiple" ? "checkbox" : "radio"} name="option" value={i} defaultChecked={chosen.includes(i)} />
                  <span className={styles.letter}>{q.type === "true_false" ? option[0] : LETTERS[i]}</span>
                  <span className={styles.optionText}><MathText text={option} /></span>
                </label>
              ))}
            </fieldset>
          )}
          <div className={styles.examActions}>
            <button type="submit" name="go" value={exam.position - 1} className={styles.secondaryButton} disabled={exam.position === 1}>Previous</button>
            <button type="submit" name="go" value="flag" className={styles.linkButton}>{q.flagged ? "Remove flag" : "Flag for review"}</button>
            <span className={styles.spacer} />
            <button type="submit" name="go" value={last ? exam.position : exam.position + 1} className={styles.primaryButton}>
              {last ? "Save answer" : "Next question"}
            </button>
          </div>
        </section>

        <aside className={styles.card} aria-label="Questions">
          <h2 className={styles.cardTitle}>Questions</h2>
          <div className={styles.questionGrid}>
            {exam.grid.map((cell, i) => {
              const tone = cell.flagged ? styles.cellFlagged : cell.answered ? styles.cellAnswered : "";
              const here = i + 1 === exam.position;
              return (
                <button
                  key={i}
                  type="submit"
                  name="go"
                  value={i + 1}
                  className={`${styles.cell} ${tone} ${here ? styles.cellCurrent : ""}`}
                  aria-current={here ? "step" : undefined}
                  aria-label={`Question ${i + 1}${cell.answered ? ", answered" : ""}${cell.flagged ? ", flagged" : ""}`}
                >
                  {i + 1}
                </button>
              );
            })}
          </div>
          <ul className={styles.legend}>
            <li><span className={`${styles.legendDot} ${styles.cellAnswered}`} /> Answered</li>
            <li><span className={`${styles.legendDot} ${styles.cellFlagged}`} /> Flagged for review</li>
            <li><span className={styles.legendDot} /> Not answered</li>
          </ul>
          <span className={styles.spacer} />
          <SubmitExamButton />
          <p className={styles.muted}><Icon name="lock" size={14} /> Answers save as you go. The exam submits itself when time ends.</p>
        </aside>
        {/* Pressed by the clock at 0:00: submits without asking. */}
        <button type="submit" id={`${FORM_ID}-timeup`} name="go" value="submit" hidden tabIndex={-1} />
      </form>
    </div>
  );
}
