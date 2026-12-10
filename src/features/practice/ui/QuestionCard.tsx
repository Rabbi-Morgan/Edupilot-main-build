// One practice question (Figma Q03): options A to E (radio for one answer, tick boxes for
// several), True / False, or a typed answer. After answering it shows "Your answer",
// "Correct answer" and "Why … is correct" (instant feedback). Plain forms: works without
// page scripts on any phone.
import { Button } from "@/components/Button/Button";
import { ButtonLink } from "@/components/Button/ButtonLink";
import { StatusChip } from "@/components/StatusChip/StatusChip";
import { Icon } from "@/components/Icon/Icon";
import { answerAction, flagAction } from "../actions";
import type { QuestionView } from "../learn";
import { LETTERS } from "../rules";
import { MathText } from "./MathText";
import styles from "./practice.module.css";

type Props = { question: QuestionView; position: number; total: number; error: string; flagged: boolean; nextHref: string };

const LEVEL: Record<string, string> = { easy: "Easy", medium: "Medium", hard: "Hard" };

export function QuestionCard({ question: q, position, total, error, flagged, nextHref }: Props) {
  const fb = q.feedback;
  const hidden = (
    <>
      <input type="hidden" name="questionId" value={q.id} />
      <input type="hidden" name="subject" value={q.subject} />
      <input type="hidden" name="topic" value={q.topic} />
      <input type="hidden" name="type" value={q.type} />
    </>
  );
  const percent = total > 0 ? Math.round((position / total) * 100) : 0;

  return (
    <section className={styles.card} aria-labelledby="question-stem">
      <div className={styles.questionHead}>
        <p className={styles.strong}>Question {position} of {total}</p>
        <StatusChip tone="brand">{q.topic} · {LEVEL[q.level]}</StatusChip>
      </div>
      <div className={styles.bar} aria-hidden="true">
        <span className={styles.barFill} style={{ width: `${percent}%` }} />
      </div>
      {q.passage && (
        <div className={styles.passage}>
          <p className={styles.strong}>{q.passage.title}</p>
          <MathText text={q.passage.body} />
        </div>
      )}
      <h2 id="question-stem" className={styles.stem}><MathText text={q.stem} /></h2>
      {/* eslint-disable-next-line @next/next/no-img-element -- a diagram from our own route, at most 300 KB */}
      {q.hasImage && <img src={`/practice/image/${q.id}`} alt="Diagram for this question" className={styles.diagram} />}

      {fb ? <Feedback question={q} /> : (
        <form action={answerAction} className={styles.formatGroup}>
          {hidden}
          {q.type === "fill_in" ? (
            <label className={styles.field}>
              Your answer
              <input name="typed" className={styles.typed} autoComplete="off" required />
            </label>
          ) : (
            <fieldset className={styles.options}>
              <legend className={styles.muted}>{q.type === "multiple" ? "Choose every right answer." : "Choose one answer."}</legend>
              {q.options.map((option, i) => (
                <label key={i} className={styles.option}>
                  <input type={q.type === "multiple" ? "checkbox" : "radio"} name="option" value={i} required={q.type !== "multiple"} />
                  <span className={styles.letter}>{q.type === "true_false" ? option[0] : LETTERS[i]}</span>
                  <span className={styles.optionText}><MathText text={option} /></span>
                </label>
              ))}
            </fieldset>
          )}
          {error && <p className={styles.error} role="alert">{error}</p>}
          <div className={styles.actions}>
            <span />
            <Button type="submit">Check answer</Button>
          </div>
        </form>
      )}

      {fb && (
        <div className={styles.actions}>
          {flagged ? (
            <p className={styles.muted} role="status">Thank you. The practice team will check this question.</p>
          ) : (
            <form action={flagAction}>
              {hidden}
              <button type="submit" className={styles.linkButton}>Flag question</button>
            </form>
          )}
          <ButtonLink href={nextHref}>Next question</ButtonLink>
        </div>
      )}
      <p className={styles.muted}>Practice mode shows the answer at once.</p>
    </section>
  );
}

function Feedback({ question: q }: { question: QuestionView }) {
  const fb = q.feedback!;
  const chosen = Array.isArray(fb.chosen) ? fb.chosen : [];
  return (
    <>
      {q.type === "fill_in" ? (
        <div className={`${styles.option} ${fb.isCorrect ? styles.right : styles.wrong}`}>
          <span className={styles.optionText}>{String(fb.chosen)}</span>
          <span className={styles.optionTag}>{fb.isCorrect ? "Correct" : "Your answer"}</span>
        </div>
      ) : (
        <ul className={styles.options}>
          {q.options.map((option, i) => {
            const isRight = fb.correct.includes(i);
            const isMine = chosen.includes(i);
            const tone = isRight ? styles.right : isMine ? styles.wrong : styles.plain;
            return (
              <li key={i} className={`${styles.option} ${tone}`}>
                <span className={styles.letter}>{q.type === "true_false" ? option[0] : LETTERS[i]}</span>
                <span className={styles.optionText}><MathText text={option} /></span>
                {isRight && <span className={styles.optionTag}>{isMine ? "Your answer · correct" : "Correct answer"}</span>}
                {!isRight && isMine && <span className={styles.optionTag}>Your answer</span>}
              </li>
            );
          })}
        </ul>
      )}
      <div className={styles.explain} role="status">
        <p className={styles.explainTitle}>
          <Icon name="shield" size={16} /> {fb.isCorrect ? "Correct." : <>The answer is <MathText text={fb.answer} />.</>}
        </p>
        {fb.explanation && <MathText text={fb.explanation} />}
      </div>
    </>
  );
}
