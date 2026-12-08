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
  // Page title and subtitle, shown in the mobile header.
  title: string;
  subtitle?: string;
  // Extra items for the right side of the top bar (e.g. <OfflineIndicator />).
  topBarExtras?: ReactNode;
  searchPlaceholder?: string;
  children: ReactNode;
};

export function AppShell(props: AppShellProps) {
  const [drawerOpen, setDrawerOpen] = useState(false);

  return (
    <div className={styles.shell}>
      <div className={`${styles.sidebar} ${drawerOpen ? styles.sidebarOpen : ""}`}>
        <Sidebar
          schoolName={props.schoolName}
          user={props.user}
          links={props.nav}
          onNavigate={() => setDrawerOpen(false)}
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
            <h1 className={styles.mobileTitle}>{props.title}</h1>
            {props.subtitle && <p className={styles.mobileSubtitle}>{props.subtitle}</p>}
          </div>
          <button type="button" className={styles.iconButton} aria-label="Notifications">
            <Icon name="bell" size={22} />
          </button>
          <Avatar name={props.user.name} size={32} />
        </header>

        <main className={styles.content}>{props.children}</main>

        <div className={styles.mobileOnly}>
          <BottomNav tabs={props.bottomNav} />
        </div>
      </div>
    </div>
  );
}
