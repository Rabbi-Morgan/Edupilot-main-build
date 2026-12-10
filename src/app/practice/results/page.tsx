// /practice/results — every mock this learner has sat (Figma Q02 "Recent mock exams", Q05).
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { ButtonLink } from "@/components/Button/ButtonLink";
import { myAttempts } from "@/features/practice/results";
import { requirePracticeUser } from "@/features/practice/session";
import { LearnerShell } from "@/features/practice/ui/LearnerShell";
import { MockTable } from "@/features/practice/ui/MockTable";
import styles from "@/features/practice/ui/practice.module.css";

export const metadata: Metadata = { title: "Results · Edupilot Practice" };

export default async function ResultsPage() {
  const user = await requirePracticeUser();
  if (user.role === "editor") redirect("/practice/team");
  const attempts = await myAttempts(user);
  return (
    <LearnerShell user={user} current="results">
      <div>
        <h1 className={styles.title}>Results</h1>
        <p className={styles.subtitle}>Your mock exams. Compared with your own earlier mocks only: pupils are not ranked.</p>
      </div>
      {attempts.length === 0 ? (
        <section className={styles.card}>
          <p className={styles.muted}>No mock exams yet. Start one from Mock exams.</p>
          <div><ButtonLink href="/practice/mocks">Mock exams</ButtonLink></div>
        </section>
      ) : (
        <MockTable attempts={attempts} />
      )}
    </LearnerShell>
  );
}
