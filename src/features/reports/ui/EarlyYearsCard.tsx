// Early years report card (Figma A07.18): no scores, no average, no grade. A dot in the column
// of the rubric level for every area (subject), the teacher's comment, the class teacher and
// Head of School comments, and the rubric key.
import { formatDay } from "@/lib/format";
import type { ClassCards, PupilCard } from "../cards";
import { formatDays } from "../card-calc";
import { CardHeader, CommentBox, Field, PreviewStrip, PupilPhoto, SignatureFooter } from "./CardParts";
import styles from "./report-card.module.css";

export function EarlyYearsCard({ data, card }: { data: ClassCards; card: PupilCard }) {
  const { pupil, attendance, numbers } = card;
  return (
    <article className={styles.page} aria-label={`Report card: ${pupil.name}`}>
      <CardHeader school={data.school} title="Early years report" term={`${data.term.termLabel} · ${data.term.sessionName}`} />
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
              <th scope="col">Area</th>
              {data.rubric.map((r) => (
                <th scope="col" key={r.position} className={styles.center}>
                  {r.label}
                </th>
              ))}
              <th scope="col">Teacher comment</th>
            </tr>
          </thead>
          <tbody>
            {numbers.subjects.map((s) => (
              <tr key={s.id}>
                <td className={styles.subject}>{s.name}</td>
                {data.rubric.map((r) => (
                  <td key={r.position} className={styles.center}>
                    {s.rubricLevel === r.position && <span className={styles.dot} role="img" aria-label={r.label} />}
                  </td>
                ))}
                <td>{s.comment || "–"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <CommentBox title="Class teacher comment" text={card.comments.classTeacher} />
      <CommentBox title="Head of School comment" text={card.comments.head} />
      <p className={styles.key}>
        Rubric key: {data.rubric.map((r) => (r.meaning ? `${r.label}, ${r.meaning.toLowerCase()}` : r.label)).join(" · ")}
      </p>
      <SignatureFooter data={data} />
    </article>
  );
}
