// Part of AppShell (768 px and up). Figma: A01 top bar (2025:95) — search on the left,
// bell, extras and avatar on the right. The search box is visual only until a sprint
// gives it something to search. Pages without search show the school's logo and name (as
// on A04 2040:74) on the left instead. Below 1024 px a menu button opens the sidebar drawer.
import type { ReactNode } from "react";
import { Avatar } from "../Avatar/Avatar";
import { Icon } from "../Icon/Icon";
import { SchoolLogo } from "../SchoolLogo/SchoolLogo";
import { StatusChip } from "../StatusChip/StatusChip";
import styles from "./TopBar.module.css";

type TopBarProps = {
  searchPlaceholder?: string;
  heading?: string;
  // The school's logo shown before its name; null shows the initials tile.
  logoUrl?: string | null;
  // Figma A03/A04 top bar: a brand chip after the school name ("2026/27 · First term").
  contextChip?: string;
  extras?: ReactNode;
  user: { name: string };
  menuOpen?: boolean;
  // Opens the sidebar drawer; the button is passed so focus can return to it.
  onMenu?: (button: HTMLButtonElement) => void;
};

export function TopBar({ searchPlaceholder, heading, logoUrl, contextChip, extras, user, menuOpen, onMenu }: TopBarProps) {
  return (
    <header className={styles.bar}>
      <div className={styles.left}>
        {onMenu && (
          <button
            type="button"
            className={styles.menuButton}
            aria-label="Open menu"
            aria-expanded={menuOpen ?? false}
            onClick={(event) => onMenu(event.currentTarget)}
          >
            <Icon name="menu" size={22} />
          </button>
        )}
        {searchPlaceholder ? (
          <label className={styles.search}>
            <Icon name="search" size={18} />
            <span className="visually-hidden">Search</span>
            <input type="search" placeholder={searchPlaceholder} className={styles.searchInput} />
          </label>
        ) : (
          <div className={styles.headingRow}>
            {heading && <SchoolLogo name={heading} src={logoUrl} size={28} />}
            <p className={styles.heading}>{heading}</p>
            {contextChip && <StatusChip tone="brand">{contextChip}</StatusChip>}
          </div>
        )}
      </div>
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
