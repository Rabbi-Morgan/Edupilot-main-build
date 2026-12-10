// /practice — the learner's home (Figma Q02 2079:172, phone Q02.m 2079:280). The practice
// team goes to the question bank instead. S16 adds "Next mock exam" and "Recent mock exams".
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ButtonLink } from "@/components/Button/ButtonLink";
import { greeting } from "@/features/dashboard/rules";
import { chooseFormatAction } from "@/features/practice/actions";
import { listFormats } from "@/features/practice/catalogue";
import { learnerHome } from "@/features/practice/learn";
import { startMockAction } from "@/features/practice/mock-actions";
import { mocksFor } from "@/features/practice/mocks";
import { myAttempts } from "@/features/practice/results";
import { CATEGORIES } from "@/features/practice/rules";
import { requirePracticeUser } from "@/features/practice/session";
import { LearnerShell } from "@/features/practice/ui/LearnerShell";
import { MockCard } from "@/features/practice/ui/MockCard";
import { MockTable } from "@/features/practice/ui/MockTable";
import styles from "@/features/practice/ui/practice.module.css";
import { greetingName } from "@/lib/names";

export const metadata: Metadata = { title: "Home · Edupilot Practice" };

const percent = (part: number, whole: number) => (whole > 0 ? Math.round((part / whole) * 100) : 0);

export default async function PracticeHomePage({ searchParams }: PageProps<"/practice">) {
  const user = await requirePracticeUser();
  if (user.role === "editor") redirect("/practice/team");
  const { change } = await searchParams;
  const home = await learnerHome(user);
  const hour = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: "Africa/Lagos" }).format(new Date());
  const hello = `${greeting(hour)}, ${greetingName(user.fullName)}`;

  // First visit (or "Change exam"): pick the exam to prepare for, grouped by category.
  if (!home.format || change) {
    const formats = (await listFormats()).filter((f) => f.live > 0);
    return (
      <LearnerShell user={user} current="home">
        <div>
          <h1 className={styles.title}>{hello}</h1>
          <p className={styles.subtitle}>Which exam are you preparing for? You can change it later.</p>
        </div>
        {formats.length === 0 && <p className={styles.muted}>Questions are being written. Check back soon.</p>}
        {CATEGORIES.map((category) => {
          const list = formats.filter((f) => f.category === category.value);
          if (list.length === 0) return null;
          return (
            <section key={category.value} className={styles.formatGroup}>
              <h2 className={styles.cardTitle}>{category.label}</h2>
              <div className={styles.formatList}>
                {list.map((f) => (
                  <form key={f.id} action={chooseFormatAction}>
                    <input type="hidden" name="formatId" value={f.id} />
                    <button type="submit" className={styles.formatButton}>
                      <span className={styles.strong}>{f.name}</span>
                      <span className={styles.muted}>{[f.forClass, `${f.live} questions`].filter(Boolean).join(" · ")}</span>
                    </button>
                  </form>
                ))}
              </div>
            </section>
          );
        })}
      </LearnerShell>
    );
  }

  const [mocks, attempts] = await Promise.all([mocksFor(user), myAttempts(user)]);
  // A mock in progress first, then the first unlocked one not sat yet, then any not sat.
  const next =
    mocks.find((m) => m.attempt && !m.attempt.finished) ??
    mocks.find((m) => !m.attempt && m.unlockedUntil) ??
    mocks.find((m) => !m.attempt) ??
    null;
  const subtitle = [user.className || home.format.forClass, `${home.format.name} preparation`].filter(Boolean).join(" · ");
  return (
    <LearnerShell user={user} current="home">
      <div className={styles.heading}>
        <div>
          <h1 className={styles.title}>{hello}</h1>
          <p className={styles.subtitle}>{subtitle}</p>
        </div>
        <Link href="/practice?change=1" className={styles.tab}>Change exam</Link>
      </div>

      <div className={styles.resultGrid}>
      <section className={styles.card}>
        <h2 className={styles.cardTitle}>{home.last ? "Continue practising" : "Start practising"}</h2>
        {home.last ? (
          <>
            <p className={styles.strong}>{home.last.subject} · {home.last.topic}</p>
            <p className={styles.muted}>{home.last.answered} of {home.last.live} questions answered</p>
            <div className={styles.bar} role="progressbar" aria-valuenow={percent(home.last.answered, home.last.live)} aria-valuemin={0} aria-valuemax={100} aria-label="Topic progress">
              <span className={styles.barFill} style={{ width: `${percent(home.last.answered, home.last.live)}%` }} />
            </div>
            <div>
              <ButtonLink href={`/practice/learn?${new URLSearchParams({ subject: home.last.subject, topic: home.last.topic })}`}>Continue</ButtonLink>
            </div>
          </>
        ) : (
          <p className={styles.muted}>Pick a subject below. Each answer shows at once whether it was right, and why.</p>
        )}
      </section>
      {next ? (
        <MockCard mock={next} start={startMockAction} title="Next mock exam" />
      ) : (
        <section className={styles.card}>
          <h2 className={styles.cardTitle}>Mock exams</h2>
          <p className={styles.muted}>Timed mock exams open with a code from your school or a Practice pack.</p>
          <div><ButtonLink href="/practice/redeem" variant="secondary">Redeem code</ButtonLink></div>
        </section>
      )}
      </div>

      <section className={styles.formatGroup}>
        <h2 className={styles.cardTitle}>Subjects</h2>
        {home.subjects.length === 0 && <p className={styles.muted}>No questions are live for {home.format.name} yet.</p>}
        <div className={styles.grid4}>
          {home.subjects.map((s) => (
            <Link key={s.subject} href={`/practice/learn?${new URLSearchParams({ subject: s.subject })}`} className={styles.subjectCard}>
              <span className={styles.strong}>{s.subject}</span>
              <span className={styles.muted}>{percent(s.answered, s.live)}% practised</span>
              <span className={styles.bar}>
                <span className={styles.barFill} style={{ width: `${percent(s.answered, s.live)}%` }} />
              </span>
            </Link>
          ))}
        </div>
      </section>

      {attempts.length > 0 && (
        <section className={styles.formatGroup}>
          <h2 className={styles.cardTitle}>Recent mock exams</h2>
          <MockTable attempts={attempts.slice(0, 5)} />
        </section>
      )}
    </LearnerShell>
  );
}
