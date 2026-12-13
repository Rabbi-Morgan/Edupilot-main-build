// Part of AppShell. Figma: A01 Director desktop sidebar (2025:3) — brand, modules, role card.
// A module with pages is a button that opens and closes its list of pages; a module with one
// page is a plain link. Collapsed (72 px) it shows only icons, each with its name as a
// tooltip, and the school's logo mark at the top. The collapse button, toggles and tooltip
// follow the owner's spec; Figma has no collapsed frame (docs/DESIGN-GAPS.md).
// Figma shows no sign-out control; it sits in the role card (logged in DESIGN-GAPS.md).
// Which modules are open and whether it is collapsed is kept by AppShell; this only draws.
import { useId, type MouseEvent } from "react";
import { Icon, type IconName } from "../Icon/Icon";
import { Avatar } from "../Avatar/Avatar";
import { NavGroupButton, NavItem, NavSubItem } from "../NavItem/NavItem";
import { SchoolLogo } from "../SchoolLogo/SchoolLogo";
import { linkKey } from "./sidebar-state";
import styles from "./Sidebar.module.css";

export type SidebarLink = {
  // Stable name for remembering open modules (src/features/navigation/menu.ts); defaults to href.
  key?: string;
  href: string;
  icon: IconName;
  label: string;
  active?: boolean;
  children?: { href: string; label: string; active?: boolean }[];
};

type SidebarProps = {
  schoolName: string;
  logoUrl?: string | null;
  user: { name: string; role: string };
  links: SidebarLink[];
  // Keys of the modules whose pages are showing.
  openKeys: string[];
  collapsed?: boolean;
  // Leave out to hide the collapse button (the phone drawer is always full width).
  onToggleCollapse?: () => void;
  onToggleModule: (key: string) => void;
  // Collapsed: a module icon was pressed. AppShell expands the sidebar and opens it.
  onExpandTo: (key: string) => void;
  // A page was chosen (closes the phone drawer).
  onNavigate?: () => void;
  // Server action that signs out. Leave out (e.g. in the component preview) to hide it.
  signOutAction?: () => Promise<void>;
  // The Platform Console's navy sidebar (Figma P01 sidebar 2173:1424).
  dark?: boolean;
};

// ids must be valid and unique on the page; keys may contain "/".
const safe = (key: string) => key.replace(/[^a-zA-Z0-9_-]/g, "_");

export function Sidebar(props: SidebarProps) {
  const { schoolName, user, links, openKeys, collapsed = false, onToggleCollapse, signOutAction } = props;
  const id = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const listId = `sidebar-${id}`;

  // Only page links close the drawer; opening a module keeps it open.
  function handleClick(event: MouseEvent<HTMLElement>) {
    if ((event.target as HTMLElement).closest("a")) props.onNavigate?.();
  }

  return (
    <nav aria-label="Main menu" className={`${styles.sidebar} ${collapsed ? styles.collapsed : ""} ${props.dark ? styles.dark : ""}`} data-collapsed={collapsed}>
      <div className={styles.header}>
        {collapsed ? (
          <SchoolLogo name={schoolName} src={props.logoUrl} size={32} />
        ) : (
          <div className={styles.brand}>
            <p className={styles.wordmark}>edupilot</p>
            <p className={styles.school}>{schoolName}</p>
          </div>
        )}
        {onToggleCollapse && (
          <button
            type="button"
            className={styles.collapseButton}
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            aria-expanded={!collapsed}
            aria-controls={listId}
            onClick={onToggleCollapse}
          >
            <Icon name={collapsed ? "chevronR" : "chevronL"} size={16} />
          </button>
        )}
      </div>

      <ul id={listId} className={styles.list} onClick={handleClick}>
        {links.map((link) => {
          const key = linkKey(link);
          const tipId = `${listId}-tip-${safe(key)}`;
          const describedBy = collapsed ? tipId : undefined;
          const tip = collapsed && (
            <span role="tooltip" id={tipId} className={styles.tip}>
              {link.label}
            </span>
          );

          if (!link.children?.length) {
            return (
              <li key={key} className={styles.module}>
                <NavItem href={link.href} icon={link.icon} label={link.label} active={link.active} describedBy={describedBy} />
                {tip}
              </li>
            );
          }

          const pagesId = `${listId}-pages-${safe(key)}`;
          const open = !collapsed && openKeys.includes(key);
          return (
            <li key={key} className={styles.module}>
              <NavGroupButton
                icon={link.icon}
                label={link.label}
                open={open}
                controls={pagesId}
                current={link.active}
                describedBy={describedBy}
                onClick={() => (collapsed ? props.onExpandTo(key) : props.onToggleModule(key))}
              />
              {tip}
              {/* Closed lists stay in the page (for the height animation) but are hidden
                  from the keyboard and screen readers. */}
              <div className={`${styles.pagesWrap} ${open ? styles.pagesOpen : ""}`} data-open={open}>
                <ul id={pagesId} className={styles.pages} aria-label={`${link.label} pages`}>
                  {link.children.map((child) => (
                    <li key={child.href}>
                      <NavSubItem {...child} />
                    </li>
                  ))}
                </ul>
              </div>
            </li>
          );
        })}
      </ul>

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
    </nav>
  );
}
