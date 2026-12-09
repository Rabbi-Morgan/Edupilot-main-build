// Classic report card (Figma A07.3) and the same card with subject teacher comments (A07.3b):
// one portrait A4 page. "Grade only" subjects show their grade and no marks.
import { formatDay } from "@/lib/format";
import type { ClassCards, PupilCard } from "../cards";
import { examKeyOf, formatDays } from "../card-calc";
import { CardHeader, CommentBox, Field, GradeChip, Mark, PreviewStrip, PupilPhoto, SignatureFooter, gradeKeyText } from "./CardParts";
import styles from "./report-card.module.css";

export function ClassicCard({ data, card, withComments }: { data: ClassCards; card: PupilCard; withComments: boolean }) {
  const examKey = examKeyOf(data.components);
  const caMax = data.components.filter((c) => c.key !== examKey).reduce((sum, c) => sum + c.max, 0);
  const examMax = data.components.find((c) => c.key === examKey)?.max ?? 0;
  const { numbers, pupil, attendance } = card;
  return (
    <article className={styles.page} aria-label={`Report card: ${pupil.name}`}>
      <CardHeader
        school={data.school}
        title={withComments ? "Terminal report · with subject comments" : "Terminal report"}
        term={`${data.term.termLabel} · ${data.term.sessionName}`}
      />
      <PreviewStrip data={data} />
      <section className={styles.panel}>
        <Field label="Pupil">{pupil.name}</Field>
        <Field label="Admission no.">{pupil.admissionNumber}</Field>
        <Field label="Days present">
          {formatDays(attendance.present)} of {attendance.openDays}
        </Field>
        <PupilPhoto name={pupil.name} photoUrl={pupil.photoUrl} />
        <Field label="Class">{data.arm.label}</Field>
        <Field label="Class size">{data.classSize}</Field>
        <Field label="Next term begins">{data.nextTermBegins ? formatDay(data.nextTermBegins) : "To be announced"}</Field>
      </section>

      <div className={styles.tableWrap}>
        <table className={styles.table}>
          <thead>
            <tr>
              <th scope="col">Subject</th>
              <th scope="col">CA ({caMax})</th>
              <th scope="col">Exam ({examMax})</th>
              <th scope="col">Total</th>
              <th scope="col">Grade</th>
              <th scope="col">{withComments ? "Subject teacher comment" : "Remark"}</th>
            </tr>
          </thead>
          <tbody>
            {numbers.subjects.map((s) => (
              <tr key={s.id}>
                <td className={styles.subject}>{s.name}</td>
                <td>{s.gradeOnly ? null : <Mark value={s.caTotal} />}</td>
                <td>{s.gradeOnly ? null : <Mark value={s.exam} />}</td>
                <td>{s.gradeOnly ? null : <Mark value={s.total} bold />}</td>
                <td>
                  <GradeChip grade={s.grade} total={s.total} bands={data.bands} passMark={data.passMark} />
                </td>
                <td>{withComments ? s.comment || "–" : s.remark}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <section className={styles.tiles}>
        <div className={styles.tile}>
          <span className={styles.label}>Total score</span>
          <p className={styles.tileValue}>
            {numbers.totalScore} of {numbers.outOf}
          </p>
        </div>
        <div className={styles.tile}>
          <span className={styles.label}>Average</span>
          <p className={styles.tileValue}>{numbers.average === null ? "–" : `${numbers.average}%`}</p>
        </div>
        <div className={styles.tile}>
          <span className={styles.label}>Overall grade</span>
          <p className={styles.tileValue}>{numbers.grade || "–"}</p>
        </div>
      </section>

      <CommentBox title="Class teacher comment" text={card.comments.classTeacher} />
      <CommentBox title="Head of School comment" text={card.comments.head} />
      <p className={styles.key}>Grade key: {gradeKeyText(data.bands)}</p>
      <SignatureFooter data={data} />
    </article>
  );
}
