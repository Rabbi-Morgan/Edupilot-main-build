// Usage:
//   <NavItem href="/" icon="home" label="Home" active />
//   <NavItem href="/setup" icon="sliders" label="Setup" hasChildren />   shows a chevron
//   <NavSubItem href="/setup/classes" label="Classes" active />
// Figma: Nav Item 2024:45 (44 px, 20 px icon) and Nav Sub Item 2115:99 (36 px, text only).
// Used inside the AppShell sidebar.
import Link from "next/link";
import { Icon, type IconName } from "../Icon/Icon";
import styles from "./NavItem.module.css";

type NavItemProps = {
  href: string;
  icon: IconName;
  label: string;
  active?: boolean;
  hasChildren?: boolean;
};

export function NavItem({ href, icon, label, active, hasChildren }: NavItemProps) {
  return (
    <Link
      href={href}
      className={`${styles.item} ${active ? styles.active : ""}`}
      aria-current={active ? "page" : undefined}
    >
      <Icon name={icon} size={20} />
      <span className={styles.label}>{label}</span>
      {hasChildren && <Icon name="chevronR" size={16} className={styles.chevron} />}
    </Link>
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
