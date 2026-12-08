// Part of AppShell (desktop only). Figma: A01 top bar (2025:95) — search on the left,
// bell, extras and avatar on the right. The search box is visual only until a sprint
// gives it something to search. Pages without search show `heading` (the school name, as
// on A04 2040:74) on the left instead.
import type { ReactNode } from "react";
import { Avatar } from "../Avatar/Avatar";
import { Icon } from "../Icon/Icon";
import { StatusChip } from "../StatusChip/StatusChip";
import styles from "./TopBar.module.css";

type TopBarProps = {
  searchPlaceholder?: string;
  heading?: string;
  // Figma A03/A04 top bar: a brand chip after the school name ("2026/27 · First term").
  contextChip?: string;
  extras?: ReactNode;
  user: { name: string };
};

export function TopBar({ searchPlaceholder, heading, contextChip, extras, user }: TopBarProps) {
  return (
    <header className={styles.bar}>
      {searchPlaceholder ? (
        <label className={styles.search}>
          <Icon name="search" size={18} />
          <span className="visually-hidden">Search</span>
          <input type="search" placeholder={searchPlaceholder} className={styles.searchInput} />
        </label>
      ) : (
        <div className={styles.headingRow}>
          <p className={styles.heading}>{heading}</p>
          {contextChip && <StatusChip tone="brand">{contextChip}</StatusChip>}
        </div>
      )}
      <div className={styles.right}>
        {extras}
        <button type="button" className={styles.bell} aria-label="Notifications">
          <Icon name="bell" size={22} />
        </button>
        <Avatar name={user.name} />
      </div>
    </header>
  );
}
