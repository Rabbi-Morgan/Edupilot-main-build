"use client";
// Usage (S1+ will wrap each signed-in page in this):
//   <AppShell
//     schoolName="Wakefield International School"
//     user={{ name: "Grace Adeyemi", role: "Director" }}
//     nav={[{ href: "/", icon: "home", label: "Home", active: true }]}
//     bottomNav={[{ href: "/", icon: "home", label: "Home", active: true }]}
//     title="Home"
//     subtitle="Tuesday 8 December"
//   >
//     page content
//   </AppShell>
//
// Desktop (768 px and up): fixed sidebar + top bar. Figma A01 Director desktop (2025:2):
// sidebar 2025:3, top bar 2025:95.
// Mobile (below 768 px): sidebar hidden, mobile header + bottom nav (Figma A01 mobile
// 2025:205, A02 mobile header 2049:253 and bottom nav 2049:262). The menu button opens the
// sidebar as a drawer; Figma shows no menu button, so it is logged in docs/DESIGN-GAPS.md.
//
// Links without an `active` value are marked active from the current URL, so a shared
// layout does not need to know which page it is showing.
import { usePathname } from "next/navigation";
import { useState, type ReactNode } from "react";
import { Avatar } from "../Avatar/Avatar";
import { Icon } from "../Icon/Icon";
import { BottomNav, type BottomNavTab } from "./BottomNav";
import { Sidebar, type SidebarLink } from "./Sidebar";
import { TopBar } from "./TopBar";
import styles from "./AppShell.module.css";

export type { BottomNavTab, SidebarLink };

type AppShellProps = {
  schoolName: string;
  user: { name: string; role: string };
  nav: SidebarLink[];
  bottomNav: BottomNavTab[];
  // Page title and subtitle, shown in the mobile header. Without a title, the label of
  // the active nav link is used (a shared layout does not know which page it wraps).
  title?: string;
  subtitle?: string;
  // Extra items for the right side of the top bar (e.g. <OfflineIndicator />).
  topBarExtras?: ReactNode;
  searchPlaceholder?: string;
  // The school's colour theme (indigo, teal, rose). Sets data-theme on the shell, so every
  // --brand-* variable inside follows the school's settings (src/styles/tokens.css).
  theme?: string;
  // Short context shown next to the school name in the top bar, e.g. "2026/27 · First term".
  contextChip?: string;
  // Server action for the sign-out button in the sidebar.
  signOutAction?: () => Promise<void>;
  children: ReactNode;
};

// "/access/users/123" counts as inside "/access/users"; "/" only matches itself.
function isCurrent(pathname: string, href: string) {
  if (href === "/") return pathname === "/";
  return pathname === href || pathname.startsWith(`${href}/`);
}

function markActive(links: SidebarLink[], pathname: string): SidebarLink[] {
  return links.map((link) => {
    // Only the closest child is active: on /calendar/import that is "Import", not also
    // "Month view" (/calendar), which would otherwise match as a parent path.
    const matches = link.children?.filter((child) => isCurrent(pathname, child.href)) ?? [];
    const closest = matches.reduce<string | undefined>((best, c) => (!best || c.href.length > best.length ? c.href : best), undefined);
    const children = link.children?.map((child) => ({
      ...child,
      active: child.active ?? child.href === closest,
    }));
    const childActive = children?.some((child) => child.active) ?? false;
    return {
      ...link,
      children,
      active: link.active ?? (childActive || isCurrent(pathname, link.href)),
    };
  });
}

export function AppShell(props: AppShellProps) {
  const [drawerOpen, setDrawerOpen] = useState(false);
  const pathname = usePathname();
  const nav = markActive(props.nav, pathname);
  const bottomNav = props.bottomNav.map((tab) => ({
    ...tab,
    active: tab.active ?? isCurrent(pathname, tab.href),
  }));
  const activeLink = nav.find((link) => link.active);
  const title =
    props.title ??
    activeLink?.children?.find((child) => child.active)?.label ??
    activeLink?.label ??
    props.schoolName;

  return (
    <div className={styles.shell} data-theme={props.theme}>
      <div className={`${styles.sidebar} ${drawerOpen ? styles.sidebarOpen : ""}`}>
        <Sidebar
          schoolName={props.schoolName}
          user={props.user}
          links={nav}
          onNavigate={() => setDrawerOpen(false)}
          signOutAction={props.signOutAction}
        />
      </div>
      {drawerOpen && (
        <button
          type="button"
          className={styles.scrim}
          aria-label="Close menu"
          onClick={() => setDrawerOpen(false)}
        />
      )}

      <div className={styles.main}>
        <div className={styles.desktopOnly}>
          <TopBar
            searchPlaceholder={props.searchPlaceholder}
            heading={props.schoolName}
            contextChip={props.contextChip}
            extras={props.topBarExtras}
            user={props.user}
          />
        </div>

        <header className={`${styles.mobileHeader} ${styles.mobileOnly}`}>
          <button
            type="button"
            className={styles.iconButton}
            aria-label="Open menu"
            aria-expanded={drawerOpen}
            onClick={() => setDrawerOpen(true)}
          >
            <Icon name="sliders" size={22} />
          </button>
          <div className={styles.titles}>
            <h1 className={styles.mobileTitle}>{title}</h1>
            {props.subtitle && <p className={styles.mobileSubtitle}>{props.subtitle}</p>}
          </div>
          <button type="button" className={styles.iconButton} aria-label="Notifications">
            <Icon name="bell" size={22} />
          </button>
          <Avatar name={props.user.name} size={32} />
        </header>

        <main className={styles.content}>{props.children}</main>

        <div className={styles.mobileOnly}>
          <BottomNav tabs={bottomNav} />
        </div>
      </div>
    </div>
  );
}
