// /practice/learn?subject=&topic= — practice mode (Figma Q03 2079:345, phone Q03.m 2079:441).
// One question at a time; after answering, the right answer and the explanation show at once.
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ButtonLink } from "@/components/Button/ButtonLink";
import { answeredQuestion, learnerHome, nextQuestion, topicsOf } from "@/features/practice/learn";
import { requirePracticeUser } from "@/features/practice/session";
import { LearnerShell } from "@/features/practice/ui/LearnerShell";
import { QuestionCard } from "@/features/practice/ui/QuestionCard";
import styles from "@/features/practice/ui/practice.module.css";

export const metadata: Metadata = { title: "Practice · Edupilot Practice" };

const one = (v: string | string[] | undefined) => (typeof v === "string" ? v : "");

export default async function PracticeLearnPage({ searchParams }: PageProps<"/practice/learn">) {
  const user = await requirePracticeUser();
  const params = await searchParams;
  if (!user.formatId) redirect("/practice");

  let subject = one(params.subject);
  if (!subject) {
    const home = await learnerHome(user);
    subject = home.last?.subject ?? home.subjects[0]?.subject ?? "";
    if (!subject) redirect("/practice");
  }
  const topics = await topicsOf(user, subject);
  if (topics.length === 0) redirect("/practice");
  const topic = topics.find((t) => t.topic === one(params.topic)) ?? topics[0];

  const answeredId = one(params.q);
  const question = answeredId ? await answeredQuestion(user, answeredId) : await nextQuestion(user, subject, topic.topic);
  // "Question 5 of 20": answered so far, plus this one when it is still to be answered.
  const position = Math.min(topic.answered + (question?.feedback ? 0 : 1), topic.live);
  const here = (t: string) => `/practice/learn?${new URLSearchParams({ subject, topic: t })}`;

  return (
    <LearnerShell user={user} current="practice">
      <div className={styles.heading}>
        <div>
          <h1 className={styles.title}>Practice: {subject}</h1>
          <p className={styles.subtitle}>{topic.topic} · Question {position} of {topic.live}</p>
        </div>
        <ButtonLink href="/practice" variant="secondary">End session</ButtonLink>
      </div>
      <div className={styles.practice}>
        <nav className={styles.topics} aria-label="Topics">
          <h2 className={styles.cardTitle}>Topics</h2>
          {topics.map((t) => (
            <Link key={t.topic} href={here(t.topic)} className={`${styles.topic} ${t.topic === topic.topic ? styles.topicActive : ""}`} aria-current={t.topic === topic.topic ? "page" : undefined}>
              <span>{t.topic}</span>
              <span>{t.live}</span>
            </Link>
          ))}
        </nav>
        {question ? (
          <QuestionCard question={question} position={position} total={topic.live} error={one(params.error)} flagged={one(params.flagged) === "1"} nextHref={here(topic.topic)} />
        ) : (
          <section className={styles.card}>
            <p className={styles.muted}>This question is no longer available.</p>
            <div><ButtonLink href={here(topic.topic)}>Next question</ButtonLink></div>
          </section>
        )}
      </div>
    </LearnerShell>
  );
}
