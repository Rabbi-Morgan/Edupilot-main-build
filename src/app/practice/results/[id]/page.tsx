// /practice/results/[id] — a mock's score and review (Figma Q05 2081:279, phone Q05.m 2081:454).
// Score, time used, flagged, unanswered; topics best to weakest; progress against the
// learner's own earlier mocks of the same subject (never other pupils); every answer with the
// right one and the explanation.
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AlertBanner } from "@/components/AlertBanner/AlertBanner";
import { ButtonLink } from "@/components/Button/ButtonLink";
import { Icon } from "@/components/Icon/Icon";
import { StatCard } from "@/components/StatCard/StatCard";
import { StatusChip } from "@/components/StatusChip/StatusChip";
import { percentOf } from "@/features/practice/mock-rules";
import { attemptResult } from "@/features/practice/results";
import { requirePracticeUser } from "@/features/practice/session";
import { LearnerShell } from "@/features/practice/ui/LearnerShell";
import { MathText } from "@/features/practice/ui/MathText";
import styles from "@/features/practice/ui/practice.module.css";
import { formatDateTime } from "@/lib/format";

export const metadata: Metadata = { title: "Mock result · Edupilot Practice" };

const RESULT = {
  correct: { tone: "success", label: "Correct" },
  incorrect: { tone: "danger", label: "Incorrect" },
  unanswered: { tone: "neutral", label: "Not answered" },
} as const;

export default async function MockResultPage({ params }: PageProps<"/practice/results/[id]">) {
  const user = await requirePracticeUser();
  const { id } = await params;
  const r = await attemptResult(user, id).catch(() => null);
  if (!r) notFound();
  const previous = r.progress.length > 1 ? r.progress[r.progress.length - 2] : null;
  // Mocks can have different lengths, so progress compares percentages, not marks.
  const before = previous && r.progress[r.progress.length - 1].id === r.id ? percentOf(previous.score, previous.total) : null;
  const now = percentOf(r.score, r.total);
  // Topics are listed best first, so the weakest is the last one.
  const weakest = r.weakTopics.at(-1);

  return (
    <LearnerShell user={user} current="results">
      <div className={styles.heading}>
        <div>
          <h1 className={styles.title}>{r.title} results</h1>
          <p className={styles.subtitle}>
            {r.formatName} {r.subject} · {formatDateTime(r.satAt)} · {r.minutesUsed} minutes used
          </p>
        </div>
        <ButtonLink href="#review">Review all answers</ButtonLink>
      </div>
      {(r.autoSubmitted || r.tabLeaves > 0) && (
        <AlertBanner tone="info" title={r.autoSubmitted ? "Submitted when the time ran out" : "Left the exam"}>
          {[r.autoSubmitted ? "Your answers were saved and marked when the timer reached 0:00." : null, r.tabLeaves > 0 ? `You left the exam ${r.tabLeaves === 1 ? "once" : `${r.tabLeaves} times`}.` : null]
            .filter(Boolean)
            .join(" ")}
        </AlertBanner>
      )}
      <div className={styles.tiles}>
        <StatCard label="Score" value={`${r.score} of ${r.total}`} delta={`${percentOf(r.score, r.total)}%`} />
        <StatCard label="Time used" value={`${r.minutesUsed} min`} delta={`of ${r.minutes} minutes`} deltaTone="neutral" />
        <StatCard label="Flagged" value={String(r.flagged)} delta="For review" deltaTone="neutral" />
        <StatCard label="Unanswered" value={String(r.unanswered)} delta={r.unanswered === 0 ? "All answered" : "Left blank"} deltaTone={r.unanswered === 0 ? "success" : "danger"} />
      </div>

      <div className={styles.resultGrid}>
        <section className={styles.card}>
          <h2 className={styles.cardTitle}>By topic</h2>
          {r.topics.map((t) => (
            <div key={t.topic} className={styles.topicScore}>
              <div className={styles.questionHead}>
                <span className={styles.muted}>{t.topic}</span>
                <span className={styles.muted}>{percentOf(t.right, t.total)}%</span>
              </div>
              <div className={styles.bar} role="progressbar" aria-label={t.topic} aria-valuenow={percentOf(t.right, t.total)} aria-valuemin={0} aria-valuemax={100}>
                <span className={styles.barFill} style={{ width: `${percentOf(t.right, t.total)}%` }} />
              </div>
            </div>
          ))}
          <p className={styles.muted}>Compared with your own earlier mocks only. Pupils are not ranked.</p>
        </section>
        <section className={styles.card}>
          <h2 className={styles.cardTitle}>Your progress</h2>
          {r.progress.map((p) => (
            <div key={p.id} className={styles.questionHead}>
              <span className={styles.muted}>{p.title} · {formatDateTime(p.satAt)}</span>
              <span className={styles.strong}>{p.score} of {p.total}</span>
            </div>
          ))}
          {(before !== null || weakest) && (
            <div className={styles.goodNews}>
              <p className={styles.explainTitle}>
                <Icon name="check" size={16} />{" "}
                {before === null ? "Keep going" : now > before ? `Up from ${before}% to ${now}%` : now < before ? `Down from ${before}% to ${now}%` : `Same score: ${now}%`}
              </p>
              {weakest && (
                <p>
                  Keep practising{" "}
                  <Link href={`/practice/learn?${new URLSearchParams({ subject: r.subject, topic: weakest })}`}>{weakest}</Link>.
                </p>
              )}
            </div>
          )}
        </section>
      </div>

      <section className={styles.card} id="review">
        <h2 className={styles.cardTitle}>Answers to review</h2>
        <ul className={styles.reviewList}>
          {r.review.map((row) => (
            <li key={row.position} className={styles.reviewRow}>
              <span className={styles.reviewQ}>{row.position}</span>
              <span className={styles.stemCell}>{row.topic}</span>
              <span className={styles.muted}>Yours: {row.yours ? <MathText text={row.yours} /> : "—"}</span>
              <span className={styles.muted}>Correct: <MathText text={row.correct} /></span>
              <span>
                <StatusChip tone={RESULT[row.result].tone}>{RESULT[row.result].label}{row.flagged ? " · flagged" : ""}</StatusChip>
              </span>
              <details className={styles.reviewDetails}>
                <summary className={styles.linkButton}>See explanation</summary>
                <div className={styles.preview}>
                  <p className={styles.strong}><MathText text={row.stem} /></p>
                  {row.options.length > 0 && (
                    <ol className={styles.reviewOptions}>
                      {row.options.map((o, i) => (
                        <li key={i}><MathText text={o} /></li>
                      ))}
                    </ol>
                  )}
                  <p className={styles.muted}>{row.explanation ? <MathText text={row.explanation} /> : "No explanation for this question."}</p>
                </div>
              </details>
            </li>
          ))}
        </ul>
      </section>
    </LearnerShell>
  );
}
