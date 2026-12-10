// The learner's top bar (Figma Q02 2079:172). Mock exams, Results and Redeem code arrive
// with S16 (docs/DESIGN-GAPS.md), so only Home and Practice show for now.
import Link from "next/link";
import type { ReactNode } from "react";
import { Avatar } from "@/components/Avatar/Avatar";
import type { PracticeUser } from "../accounts";
import { signOutAction } from "../actions";
import styles from "./practice.module.css";

export function LearnerShell({ user, current, children }: { user: PracticeUser; current: "home" | "practice"; children: ReactNode }) {
  const tab = (href: string, label: string, key: typeof current) => (
    <Link href={href} className={`${styles.tab} ${current === key ? styles.tabActive : ""}`} aria-current={current === key ? "page" : undefined}>
      {label}
    </Link>
  );
  return (
    <div className={styles.shell}>
      <header className={styles.topBar}>
        <Link href="/practice" className={styles.logo}>
          edupilot <span className={styles.logoTag}>PRACTICE</span>
        </Link>
        <nav className={styles.tabs} aria-label="Practice">
          {tab("/practice", "Home", "home")}
          {tab("/practice/learn", "Practice", "practice")}
        </nav>
        <div className={styles.who}>
          <span className={styles.whoName}>{user.fullName}</span>
          <Avatar name={user.fullName} />
          <form action={signOutAction}>
            <button type="submit" className={styles.signOut}>Sign out</button>
          </form>
        </div>
      </header>
      <main className={styles.main}>{children}</main>
    </div>
  );
}
