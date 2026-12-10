// Two-panel layout for the sign-in pages (Figma A02.1–A02.3: 2027:2, 2027:50, 2027:100;
// mobile 2027:141). Brand panel on the left, form on the right; on phones the brand
// panel shrinks to a header.
// Figma's footer reads "Wakefield International School · Powered by Edupilot". Before sign-in
// we do not know the school (one app serves all schools), so only "Powered by Edupilot"
// is shown — logged in docs/DESIGN-GAPS.md.
import type { ReactNode } from "react";
import { Icon } from "@/components/Icon/Icon";
import styles from "./AuthLayout.module.css";

const POINTS = [
  "Attendance, results and fees in one system",
  "Parents see only their own children",
  "Every change is recorded and reversible",
];

// Practice (S15, Figma Q01.1) uses the same layout with its own tagline and points.
type AuthLayoutProps = { children: ReactNode; tagline?: string; points?: string[] };

export function AuthLayout({ children, tagline = "One calm place for every school record.", points = POINTS }: AuthLayoutProps) {
  return (
    <div className={styles.page}>
      <aside className={styles.brand}>
        <span className={`${styles.circle} ${styles.c1}`} aria-hidden="true" />
        <span className={`${styles.circle} ${styles.c2}`} aria-hidden="true" />
        <span className={`${styles.circle} ${styles.c3}`} aria-hidden="true" />
        <p className={styles.logo}>
          <Icon name="school" size={28} />
          edupilot
        </p>
        <div className={styles.spacer} />
        <p className={styles.tagline}>{tagline}</p>
        <ul className={styles.points}>
          {points.map((point) => (
            <li key={point}>
              <Icon name="check" size={20} />
              {point}
            </li>
          ))}
        </ul>
        <p className={styles.footer}>Powered by Edupilot</p>
      </aside>
      <main className={styles.formArea}>
        <div className={styles.column}>{children}</div>
      </main>
    </div>
  );
}
