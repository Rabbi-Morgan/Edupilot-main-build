// Landscape report card (Figma A07.3c, Wakefield's Excel design): two A4 landscape pages.
// Page 1: pupil details, attendance, and the subject table grouped as the school set it
// (e.g. Literacy, Numeracy, then subjects on their own row, then "Other" grade-only subjects),
// with highest mark and class average for comparison. Page 2: the pupil-vs-class chart, grade
// key, comments, signatures and next term.
// Effective traits and homework rating are not entered yet (BACKLOG), so their boxes are left out.
import { formatDay } from "@/lib/format";
import type { ClassCards, PupilCard } from "../cards";
import { examKeyOf, formatDays, type CardSubjectRow } from "../card-calc";
import { CardHeader, GradeChip, Mark, PreviewStrip, PupilPhoto } from "./CardParts";
import { ScoreChart } from "./ScoreChart";
import styles from "./report-card.module.css";

type Section = { label: string; rows: CardSubjectRow[]; shared: boolean };

// Rows that print together: a group shares one label and one remark; a subject on its own row
// keeps its own remark; grade-only subjects go under their group name or "Other".
function sectionsOf(rows: CardSubjectRow[]): Section[] {
  const out: Section[] = [];
  for (const row of rows) {
    const label = row.gradeOnly ? row.group || "Other" : row.group;
    const last = out[out.length - 1];
    if (label && last && last.label === label && last.rows[0].gradeOnly === row.gradeOnly) last.rows.push(row);
    else out.push({ label, rows: [row], shared: Boolean(label) && !row.gradeOnly });
  }
  return out;
}

// One remark for a group: each subject teacher's comment, once.
function groupRemark(rows: CardSubjectRow[]): string {
  return [...new Set(rows.map((r) => r.comment.trim()).filter(Boolean))].join(" ");
}

export function LandscapeCard({ data, card }: { data: ClassCards; card: PupilCard }) {
  const examKey = examKeyOf(data.components);
  const caParts = data.components.filter((c) => c.key !== examKey);
  const { numbers, pupil, attendance } = card;
  const sections = sectionsOf(numbers.subjects);
  const numberColumns = caParts.length + 4; // highest, the CAs, CA total, exam, total
  const term = `${data.term.termLabel} · ${data.term.sessionName}`;

  return (
    <>
      <article className={`${styles.page} ${styles.landscape}`} aria-label={`Report card page 1: ${pupil.name}`}>
        <CardHeader school={data.school} title="Pupil's progress report" term={term} />
        <PreviewStrip data={data} />
        <section className={styles.infoRow}>
          <dl className={styles.infoBox}>
            <dt className={styles.label}>Pupil name</dt>
            <dd className={styles.value}>{pupil.name}</dd>
            <dt className={styles.label}>Admission no.</dt>
            <dd className={styles.value}>{pupil.admissionNumber}</dd>
            <dt className={styles.label}>Class</dt>
            <dd className={styles.value}>{data.arm.label}</dd>
            <dt className={styles.label}>Age / Gender</dt>
            <dd className={styles.value}>
              {pupil.age} years · {pupil.gender}
            </dd>
            <dt className={styles.label}>Class size</dt>
            <dd className={styles.value}>{data.classSize}</dd>
          </dl>
          <dl className={styles.infoBox}>
            <dt className={styles.label}>Session</dt>
            <dd className={styles.value}>{data.term.sessionName}</dd>
            <dt className={styles.label}>Term</dt>
            <dd className={styles.value}>{data.term.termLabel}</dd>
            <dt className={styles.label}>Next term begins</dt>
            <dd className={styles.value}>{data.nextTermBegins ? formatDay(data.nextTermBegins) : "To be announced"}</dd>
          </dl>
          <dl className={styles.infoBox}>
            <dt className={styles.label}>School opened</dt>
            <dd className={styles.value}>{attendance.openDays}</dd>
            <dt className={styles.label}>Absent</dt>
            <dd className={styles.value}>{formatDays(attendance.absent)}</dd>
            <dt className={styles.label}>Present</dt>
            <dd className={styles.value}>{formatDays(attendance.present)}</dd>
          </dl>
          <div className={styles.photoBox}>
            <PupilPhoto name={pupil.name} photoUrl={pupil.photoUrl} />
            <div>
              <span className={styles.label}>Overall average</span>
              <div className={styles.bigAverage}>
                {numbers.average === null ? "–" : `${numbers.average}%`} · Grade {numbers.grade || "–"}
              </div>
            </div>
          </div>
        </section>

        <p className={styles.band}>Academic performance · Class average {data.classAverage === null ? "–" : `${data.classAverage}%`}</p>
        <table className={styles.wide}>
          <thead>
            <tr>
              <th scope="col">
                <span className="visually-hidden">Group</span>
              </th>
              <th scope="col" className={styles.left}>
                Subject
              </th>
              <th scope="col">Highest mark</th>
              {caParts.map((c) => (
                <th scope="col" key={c.key}>
                  {c.name}
                </th>
              ))}
              <th scope="col">CA total</th>
              <th scope="col">Exam</th>
              <th scope="col">Total</th>
              <th scope="col">Grade</th>
              <th scope="col">Class avg</th>
              <th scope="col" className={styles.left}>
                Teacher&apos;s remarks
              </th>
            </tr>
          </thead>
          <tbody>
            {sections.map((section) =>
              section.rows.map((s, i) => (
                <tr key={s.id}>
                  {/* One group label for the group's rows; a subject on its own row has an empty cell. */}
                  {i === 0 && (
                    <td className={section.label ? styles.groupCell : undefined} rowSpan={section.rows.length}>
                      {section.label}
                    </td>
                  )}
                  <td className={`${styles.left} ${styles.subject}`}>{s.name}</td>
                  {s.gradeOnly ? (
                    <td colSpan={numberColumns} />
                  ) : (
                    <>
                      <td>
                        <Mark value={s.highest} />
                      </td>
                      {caParts.map((c) => (
                        <td key={c.key}>
                          <Mark value={typeof s.marks[c.key] === "number" ? s.marks[c.key] : null} />
                        </td>
                      ))}
                      <td>
                        <Mark value={s.caTotal} />
                      </td>
                      <td>
                        <Mark value={s.exam} />
                      </td>
                      <td>
                        <Mark value={s.total} bold />
                      </td>
                    </>
                  )}
                  <td>
                    <GradeChip grade={s.grade} total={s.total} bands={data.bands} passMark={data.passMark} />
                  </td>
                  <td>{s.gradeOnly ? null : <Mark value={s.classAverage} />}</td>
                  {section.shared ? (
                    i === 0 && (
                      <td className={styles.remarkCell} rowSpan={section.rows.length}>
                        {groupRemark(section.rows)}
                      </td>
                    )
                  ) : (
                    <td className={styles.remarkCell}>{s.comment}</td>
                  )}
                </tr>
              )),
            )}
          </tbody>
        </table>
        <p className={styles.small}>Highest mark and class average are for comparison only. Pupils are not ranked. Page 1 of 2</p>
      </article>

      <article className={`${styles.page} ${styles.landscape}`} aria-label={`Report card page 2: ${pupil.name}`}>
        <div className={styles.pageTwoHeader}>
          <span>
            {data.school.name} · {pupil.name} · {data.arm.label} · {data.term.termLabel} {data.term.sessionName}
          </span>
          <span className={styles.small}>Page 2 of 2</span>
        </div>
        <PreviewStrip data={data} />
        <section className={styles.boxes}>
          <div className={styles.box}>
            <h2 className={styles.boxTitle}>Subjects · pupil vs class average</h2>
            <ScoreChart units={numbers.units} />
          </div>
          <div className={styles.box}>
            <h2 className={styles.boxTitle}>Grade key</h2>
            <div className={styles.keyGrid}>
              {data.bands.map((b) => (
                <span key={b.grade}>
                  <strong>{b.grade}</strong> {b.min === 0 ? `Below ${b.max + 1}` : `${b.min} to ${b.max}`} · {b.remark}
                </span>
              ))}
            </div>
          </div>
        </section>
        <section className={styles.twoComments}>
          <div className={styles.box}>
            <h2 className={styles.boxTitle}>Class teacher&apos;s comment</h2>
            <p className={styles.commentText}>{card.comments.classTeacher || "–"}</p>
          </div>
          <div className={styles.box}>
            <h2 className={styles.boxTitle}>Head of School&apos;s comment</h2>
            <p className={styles.commentText}>{card.comments.head || "–"}</p>
          </div>
        </section>
        <footer className={styles.footer}>
          <div className={styles.signature}>
            <div className={styles.signName}>{data.classTeacher}</div>
            <p className={styles.signRole}>Class teacher signature{data.approval ? ` · Date: ${data.approval.on}` : ""}</p>
          </div>
          <div className={styles.signature}>
            <div className={styles.signName}>{data.headName}</div>
            <p className={styles.signRole}>Head of School signature{data.approval ? ` · Date: ${data.approval.on}` : ""}</p>
          </div>
          <div className={styles.nextTerm}>
            <span className={styles.reportTitle}>Next term begins</span>
            <p className={styles.nextTermDate}>{data.nextTermBegins ? formatDay(data.nextTermBegins) : "To be announced"}</p>
          </div>
        </footer>
        {data.approval && (
          <p className={styles.approved} style={{ marginLeft: 0 }}>
            Approved by {data.approval.by} · {data.approval.on}
          </p>
        )}
      </article>
    </>
  );
}
