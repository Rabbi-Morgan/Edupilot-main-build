// Director cards (Figma A01 Home / Director): "Needs your attention" and "Today at the gate".
import { ButtonLink } from "@/components/Button/ButtonLink";
import { StatusChip } from "@/components/StatusChip/StatusChip";
import type { AttentionItem, Home } from "../home";
import styles from "./home.module.css";

export function AttentionCard({ items }: { items: AttentionItem[] }) {
  return (
    <section className={styles.card} aria-labelledby="attention-title">
      <div className={styles.cardHead}>
        <h2 id="attention-title" className={styles.cardTitle}>
          Needs your attention
        </h2>
        <span className={styles.cardSub}>Items waiting for a decision</span>
      </div>
      {items.length === 0 ? (
        <p className={styles.empty}>Nothing is waiting for you.</p>
      ) : (
        items.map((item) => (
          <div key={item.key} className={styles.item}>
            <div className={styles.itemText}>
              <span className={styles.itemTitle}>{item.title}</span>
              <span className={styles.itemDetail}>{item.detail}</span>
            </div>
            <StatusChip tone={item.chip.tone}>{item.chip.label}</StatusChip>
            <ButtonLink href={item.action.href} variant="secondary" size="sm">
              {item.action.label}
            </ButtonLink>
          </div>
        ))
      )}
    </section>
  );
}

export function GateCard({ gate }: { gate: NonNullable<Home["gate"]> }) {
  const share = gate.expected ? Math.min(100, Math.round((gate.scanned / gate.expected) * 100)) : 0;
  return (
    <section className={styles.card} aria-labelledby="gate-title">
      <div className={styles.cardHead}>
        <h2 id="gate-title" className={styles.cardTitle}>
          Today at the gate
        </h2>
        <span className={styles.cardSub}>Pupils scanned in today</span>
      </div>
      <p className={styles.gateCount}>
        <strong>{gate.scanned}</strong> of {gate.expected} pupils scanned in
      </p>
      <div className={styles.bar} role="img" aria-label={`${share}% scanned in`}>
        <div className={styles.barFill} style={{ width: `${share}%` }} />
      </div>
      <dl className={styles.rows}>
        <dt>Late arrivals</dt>
        <dd>
          {gate.late} after {gate.lateAfter}
        </dd>
        <dt>Not yet scanned</dt>
        <dd>{gate.notYet === 1 ? "1 pupil" : `${gate.notYet} pupils`}</dd>
      </dl>
    </section>
  );
}
