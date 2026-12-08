// Part of AppShell (mobile only). Figma: bottom nav 2049:262 — 4 or 5 tabs, 22 px icon
// above a 12 px label; the active tab uses the brand text colour.
import Link from "next/link";
import { Icon, type IconName } from "../Icon/Icon";
import styles from "./BottomNav.module.css";

export type BottomNavTab = {
  href: string;
  icon: IconName;
  label: string;
  active?: boolean;
};

export function BottomNav({ tabs }: { tabs: BottomNavTab[] }) {
  return (
    <nav aria-label="Main" className={styles.nav}>
      {tabs.map((tab) => (
        <Link
          key={tab.href}
          href={tab.href}
          className={`${styles.tab} ${tab.active ? styles.active : ""}`}
          aria-current={tab.active ? "page" : undefined}
        >
          <Icon name={tab.icon} size={22} />
          {tab.label}
        </Link>
      ))}
    </nav>
  );
}
