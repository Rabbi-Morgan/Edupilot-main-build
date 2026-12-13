// Usage:
//   <NavItem href="/" icon="home" label="Home" active />                      a module with one page
//   <NavGroupButton icon="results" label="Results" open controls="results-pages" onClick={…} />
//                                                                             a module with pages (toggle)
//   <NavSubItem href="/setup/classes" label="Classes" active />
// Figma: Nav Item 2024:45 (44 px, 20 px icon) and Nav Sub Item 2115:99 (36 px, text only).
// Used inside the AppShell sidebar. `describedBy` points at the tooltip shown when the sidebar
// is collapsed to icons; the label stays in the accessible name either way.
import Link from "next/link";
import { Icon, type IconName } from "../Icon/Icon";
import styles from "./NavItem.module.css";

type NavItemProps = {
  href: string;
  icon: IconName;
  label: string;
  active?: boolean;
  describedBy?: string;
};

export function NavItem({ href, icon, label, active, describedBy }: NavItemProps) {
  return (
    <Link
      href={href}
      className={`${styles.item} ${active ? styles.active : ""}`}
      aria-current={active ? "page" : undefined}
      aria-describedby={describedBy}
    >
      <Icon name={icon} size={20} />
      <span className={styles.label}>{label}</span>
    </Link>
  );
}

type NavGroupButtonProps = {
  icon: IconName;
  label: string;
  open: boolean;
  // The id of the list of pages this button opens and closes.
  controls: string;
  // The current page is inside this module.
  current?: boolean;
  describedBy?: string;
  onClick: () => void;
};

// A real <button>, so Enter and Space toggle it with no extra code.
export function NavGroupButton({ icon, label, open, controls, current, describedBy, onClick }: NavGroupButtonProps) {
  return (
    <button
      type="button"
      className={`${styles.item} ${styles.groupButton} ${current ? styles.current : ""}`}
      aria-expanded={open}
      aria-controls={controls}
      data-current={current || undefined}
      aria-describedby={describedBy}
      onClick={onClick}
    >
      <Icon name={icon} size={20} />
      <span className={styles.label}>{label}</span>
      {/* Points right when closed, down when open (turned by CSS). */}
      <Icon name="chevronR" size={16} className={`${styles.chevron} ${open ? styles.chevronOpen : ""}`} />
    </button>
  );
}

type NavSubItemProps = {
  href: string;
  label: string;
  active?: boolean;
};

export function NavSubItem({ href, label, active }: NavSubItemProps) {
  return (
    <Link
      href={href}
      className={`${styles.subItem} ${active ? styles.active : ""}`}
      aria-current={active ? "page" : undefined}
    >
      {label}
    </Link>
  );
}
