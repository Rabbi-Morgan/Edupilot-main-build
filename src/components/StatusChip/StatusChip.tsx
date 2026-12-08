// Usage: <StatusChip tone="success">Paid</StatusChip>
// Tones: neutral, brand, success, warning, danger, info.
// Figma: Status Chip 2022:233. Rule from Figma: always pair colour with a text label,
// never colour alone (colour-blind users rely on the words).
import type { ReactNode } from "react";
import styles from "./StatusChip.module.css";

export type ChipTone = "neutral" | "brand" | "success" | "warning" | "danger" | "info";

type StatusChipProps = {
  tone?: ChipTone;
  children: ReactNode;
};

export function StatusChip({ tone = "neutral", children }: StatusChipProps) {
  return (
    <span className={`${styles.chip} ${styles[tone]}`}>
      <span className={styles.dot} aria-hidden="true" />
      {children}
    </span>
  );
}
