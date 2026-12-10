// One mock on the learner's pages (Figma Q02 "Next mock exam" card): what it is, whether it is
// unlocked, and Start / Continue / See result.
import { Button } from "@/components/Button/Button";
import { ButtonLink } from "@/components/Button/ButtonLink";
import { StatusChip } from "@/components/StatusChip/StatusChip";
import { formatDay } from "@/lib/format";
import type { LearnerMock } from "../mocks";
import { percentOf } from "../mock-rules";
import styles from "./practice.module.css";

export function MockCard({ mock, start, title }: { mock: LearnerMock; start: (form: FormData) => Promise<void>; title?: string }) {
  const a = mock.attempt;
  return (
    <section className={styles.card}>
      {title && <h2 className={styles.cardTitle}>{title}</h2>}
      <p className={styles.strong}>{mock.name}</p>
      <p className={styles.muted}>{mock.questions} questions · {mock.minutes} minutes · the timer runs on our server</p>
      <div>
        {a?.finished ? (
          <StatusChip tone="success">Done · {a.score} of {a.total} · {percentOf(a.score ?? 0, a.total)}%</StatusChip>
        ) : mock.unlockedUntil ? (
          <StatusChip tone="success">Unlocked until {formatDay(mock.unlockedUntil)}</StatusChip>
        ) : (
          <StatusChip>Locked · redeem a code</StatusChip>
        )}
      </div>
      <div>
        {a?.finished ? (
          <ButtonLink href={`/practice/results/${a.id}`} variant="secondary">See result</ButtonLink>
        ) : a ? (
          <ButtonLink href={`/practice/exam/${a.id}`}>Continue mock exam</ButtonLink>
        ) : mock.unlockedUntil ? (
          <form action={start}>
            <input type="hidden" name="mockId" value={mock.id} />
            <Button type="submit" variant="secondary">Start mock exam</Button>
          </form>
        ) : (
          <ButtonLink href="/practice/redeem" variant="secondary">Redeem code</ButtonLink>
        )}
      </div>
    </section>
  );
}
