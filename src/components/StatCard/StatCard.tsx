// Usage: <StatCard label="Pupils present today" value="331" delta="+4 vs yesterday" />
// Use deltaTone="danger" when the change is bad news (e.g. more absences).
// Figma: Stat Card 2024:28.
import styles from "./StatCard.module.css";

type StatCardProps = {
  label: string;
  value: string;
  delta?: string;
  deltaTone?: "success" | "danger" | "neutral";
};

export function StatCard({ label, value, delta, deltaTone = "success" }: StatCardProps) {
  return (
    <div className={styles.card}>
      <p className={styles.label}>{label}</p>
      <p className={styles.value}>{value}</p>
      {delta && <p className={`${styles.delta} ${styles[deltaTone]}`}>{delta}</p>}
    </div>
  );
}
