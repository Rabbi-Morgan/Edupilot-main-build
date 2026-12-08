// Part of AppShell. Figma: A01 Director desktop sidebar (2025:3) — brand, nav items,
// role card at the bottom. Links with `children` show their sub items underneath.
// Figma shows no sign-out control; it sits in the role card (logged in DESIGN-GAPS.md).
import { Icon, type IconName } from "../Icon/Icon";
import { Avatar } from "../Avatar/Avatar";
import { NavItem, NavSubItem } from "../NavItem/NavItem";
import styles from "./Sidebar.module.css";

export type SidebarLink = {
  href: string;
  icon: IconName;
  label: string;
  active?: boolean;
  children?: { href: string; label: string; active?: boolean }[];
};

type SidebarProps = {
  schoolName: string;
  user: { name: string; role: string };
  links: SidebarLink[];
  onNavigate?: () => void;
  // Server action that signs out. Leave out (e.g. in the component preview) to hide it.
  signOutAction?: () => Promise<void>;
};

export function Sidebar({ schoolName, user, links, onNavigate, signOutAction }: SidebarProps) {
  return (
    <aside className={styles.sidebar}>
      <div className={styles.brand}>
        <p className={styles.wordmark}>edupilot</p>
        <p className={styles.school}>{schoolName}</p>
      </div>

      <nav aria-label="Main" className={styles.nav} onClick={onNavigate}>
        {links.map((link) => (
          <div key={link.href} className={styles.group}>
            <NavItem
              href={link.href}
              icon={link.icon}
              label={link.label}
              active={link.active}
              hasChildren={Boolean(link.children?.length)}
            />
            {link.children?.map((child) => (
              <NavSubItem key={child.href} {...child} />
            ))}
          </div>
        ))}
      </nav>

      <div className={styles.roleCard}>
        <Avatar name={user.name} size={36} />
        <div className={styles.who}>
          <p className={styles.name}>{user.name}</p>
          <p className={styles.role}>{user.role}</p>
        </div>
        {signOutAction && (
          <form action={signOutAction} className={styles.signOut}>
            <button type="submit" className={styles.signOutButton} aria-label="Sign out" title="Sign out">
              <Icon name="logout" size={18} />
            </button>
          </form>
        )}
      </div>
    </aside>
  );
}
