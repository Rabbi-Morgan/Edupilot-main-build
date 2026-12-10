// /practice/mocks — the learner's mock exams (Figma Q02 top bar "Mock exams"; no frame of its
// own, docs/DESIGN-GAPS.md). Unlocked mocks can be started once; locked ones say a code opens
// them; finished ones link to the result.
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AlertBanner } from "@/components/AlertBanner/AlertBanner";
import { ButtonLink } from "@/components/Button/ButtonLink";
import { StatusChip } from "@/components/StatusChip/StatusChip";
import { startMockAction } from "@/features/practice/mock-actions";
import { mocksFor } from "@/features/practice/mocks";
import { requirePracticeUser } from "@/features/practice/session";
import { LearnerShell } from "@/features/practice/ui/LearnerShell";
import { MockCard } from "@/features/practice/ui/MockCard";
import styles from "@/features/practice/ui/practice.module.css";

export const metadata: Metadata = { title: "Mock exams · Edupilot Practice" };

export default async function MocksPage({ searchParams }: PageProps<"/practice/mocks">) {
  const user = await requirePracticeUser();
  if (user.role === "editor") redirect("/practice/team/mocks");
  const { error } = await searchParams;
  const mocks = await mocksFor(user);
  return (
    <LearnerShell user={user} current="mocks">
      <div className={styles.heading}>
        <div>
          <h1 className={styles.title}>Mock exams</h1>
          <p className={styles.subtitle}>Timed like the real exam. Each mock can be sat once; the timer runs on our server.</p>
        </div>
        <ButtonLink href="/practice/redeem" variant="secondary">Redeem code</ButtonLink>
      </div>
      {typeof error === "string" && <AlertBanner tone="danger" title="The mock did not start">{error}</AlertBanner>}
      {mocks.length === 0 && (
        <section className={styles.card}>
          <p className={styles.strong}>No mock exams yet</p>
          <p className={styles.muted}>Choose your exam on the Home page, or redeem a code from your school or a Practice pack.</p>
        </section>
      )}
      <div className={styles.formatList}>
        {mocks.map((m) => (
          <MockCard key={m.id} mock={m} start={startMockAction} />
        ))}
      </div>
      <p className={styles.muted}>
        <StatusChip tone="info">Your results stay yours</StatusChip> Pupils are never ranked.
      </p>
    </LearnerShell>
  );
}
