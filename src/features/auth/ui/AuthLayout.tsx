// Two-panel layout for the sign-in pages (Figma A02.1–A02.3: 2027:2, 2027:50, 2027:100;
// mobile 2027:141). Brand panel on the left, form on the right; on phones the brand
// panel shrinks to a header.
// Figma's footer reads "Wakefield International School · Powered by Edupilot". S26: at a school's
// own address (wakefield.edu-pilot.net) we know the school, so its name and colour are shown;
// elsewhere (shared address, console, Practice, one-address mode) only "Powered by Edupilot".
import type { ReactNode } from "react";
import { Icon } from "@/components/Icon/Icon";
import { hostSchoolLook } from "@/features/school-address/server";
import styles from "./AuthLayout.module.css";

const POINTS = [
  "Attendance, results and fees in one system",
  "Parents see only their own children",
  "Every change is recorded and reversible",
];

// Practice (S15, Figma Q01.1) uses the same layout with its own tagline and points.
type AuthLayoutProps = { children: ReactNode; tagline?: string; points?: string[] };

export async function AuthLayout({ children, tagline = "One calm place for every school record.", points = POINTS }: AuthLayoutProps) {
  const school = await hostSchoolLook();
  return (
    <div className={styles.page} data-theme={school?.theme}>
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
        <p className={styles.footer}>{school ? `${school.name} · Powered by Edupilot` : "Powered by Edupilot"}</p>
      </aside>
      <main className={styles.formArea}>
        <div className={styles.column}>{children}</div>
      </main>
    </div>
  );
}
