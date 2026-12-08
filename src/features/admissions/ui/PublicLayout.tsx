// Page frame for the public application pages (/apply/<slug>): the school's own colour
// (data-theme), logo and name above a single column. No Figma frame (docs/DESIGN-GAPS.md);
// spacing and type follow the sign-in pages (A02).
import type { ReactNode } from "react";
import styles from "@/features/pupils/ui/people.module.css";
import own from "./admissions.module.css";

export function PublicLayout({
  slug,
  schoolName,
  theme,
  hasLogo,
  logoVersion,
  subtitle,
  children,
}: {
  slug: string;
  schoolName: string;
  theme: string;
  hasLogo: boolean;
  logoVersion: number;
  subtitle?: string;
  children: ReactNode;
}) {
  return (
    <div data-theme={theme} className={own.publicPage}>
      <main className={own.publicColumn}>
        <header className={own.schoolHead}>
          {hasLogo && (
            // eslint-disable-next-line @next/next/no-img-element -- small logo from our own route
            <img src={`/apply/${slug}/logo?v=${logoVersion}`} alt="" className={own.schoolLogo} />
          )}
          <div>
            <p className={styles.cardTitle}>{schoolName}</p>
            {subtitle && <p className={styles.muted}>{subtitle}</p>}
          </div>
        </header>
        {children}
        <p className={styles.muted}>Powered by Edupilot</p>
      </main>
    </div>
  );
}
