"use client";
// Usage (every signed-in page is wrapped in this by src/app/(app)/layout.tsx):
//   <AppShell
//     schoolName="Wakefield International School"
//     logoUrl="/school/logo?v=…"            (null when the school has no logo)
//     user={{ name: "Grace Adeyemi", role: "Director" }}
//     nav={menuFor(actor)}                  (src/features/navigation/menu.ts)
//     bottomNav={bottomNavFor(actor)}
//   >
//     page content
//   </AppShell>
//
// 1024 px and up: sidebar beside the page, collapsible to icons (72 px); the choice and the open
//   modules are remembered in this browser for the person in rememberAs (edupilot.sidebar.*:<id>).
// accordion: one module open at a time, the current page's module opened on load (the console).
// Below 1024 px: the sidebar is a drawer over the page, opened by the menu button in the top
//   bar and closed by tapping outside it, Escape, or choosing a page.
// Below 768 px: the top bar becomes the mobile header and a bottom nav appears (Figma A01
//   mobile 2025:205, header 2049:253, bottom nav 2049:262).
// Desktop Figma: A01 Director desktop (2025:2), sidebar 2025:3, top bar 2025:95.
//
// Links without an `active` value are marked active from the current URL, so a shared
// layout does not need to know which page it is showing.
import { usePathname } from "next/navigation";
import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { Avatar } from "../Avatar/Avatar";
import { Icon } from "../Icon/Icon";
import { BottomNav, type BottomNavTab } from "./BottomNav";
import { Sidebar, type SidebarLink } from "./Sidebar";
import { TopBar } from "./TopBar";
import {
  accordionOpen,
  currentModule,
  initialOpen,
  isCurrent,
  markActive,
  readCollapsed,
  readOpen,
  toggleOne,
  toggleOpen,
  writeCollapsed,
  writeOpen,
} from "./sidebar-state";
import styles from "./AppShell.module.css";

export type { BottomNavTab, SidebarLink };

type AppShellProps = {
  schoolName: string;
  // The school's uploaded logo; null or left out shows the initials tile instead.
  logoUrl?: string | null;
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
  // "dark": the navy Platform Console sidebar (Figma P01, 2173:1424). Default: the school app's white one.
  sidebarTone?: "light" | "dark";
  // Who is signed in (a user or owner id): the sidebar state is remembered per person.
  rememberAs?: string;
  // One module open at a time (Figma console accordion 2173:1367).
  accordion?: boolean;
  children: ReactNode;
};

const DRAWER_QUERY = "(max-width: 1023px)";

// True below 1024 px. The server always draws the desktop layout (false).
function useDrawerLayout(): boolean {
  return useSyncExternalStore(
    (onChange) => {
      const query = window.matchMedia(DRAWER_QUERY);
      query.addEventListener("change", onChange);
      return () => query.removeEventListener("change", onChange);
    },
    () => window.matchMedia(DRAWER_QUERY).matches,
    () => false,
  );
}

// localStorage only exists in the browser; reading it can throw when storage is blocked.
function browserStore(): Storage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

export function AppShell(props: AppShellProps) {
  const pathname = usePathname();
  const nav = markActive(props.nav, pathname);
  const current = currentModule(nav);
  const drawerLayout = useDrawerLayout();
  const scope = props.rememberAs;
  const accordion = props.accordion ?? false;

  const [collapsed, setCollapsed] = useState(false);
  // The current page's module starts open, so the first drawing already shows it.
  const [openKeys, setOpenKeys] = useState<string[]>(() => (current ? [current] : []));
  const [drawerOpen, setDrawerOpen] = useState(false);
  // The width animation is switched on only after the remembered state is applied, so a
  // collapsed sidebar does not visibly shrink on every page load.
  const [animate, setAnimate] = useState(false);
  const menuButton = useRef<HTMLButtonElement | null>(null);
  const sidebarBox = useRef<HTMLDivElement>(null);

  // Apply what this browser remembers before the first paint.
  useLayoutEffect(() => {
    const store = browserStore();
    /* eslint-disable react-hooks/set-state-in-effect -- reading localStorage can only happen in the browser, after the server drawing */
    setCollapsed(readCollapsed(store, scope));
    // What was stored, plus the current module that is already open (accordion: just one).
    setOpenKeys((open) => (accordion ? accordionOpen(readOpen(store, scope), open[0]) : [...new Set([...readOpen(store, scope), ...open])]));
    /* eslint-enable react-hooks/set-state-in-effect */
    const frame = requestAnimationFrame(() => setAnimate(true));
    return () => cancelAnimationFrame(frame);
    // Read once, after the first drawing; scope and accordion do not change while the shell is shown.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Moving to a page in another module opens that module (whatever was stored), and a new
  // page closes the phone drawer.
  const [shownPath, setShownPath] = useState(pathname);
  if (shownPath !== pathname) {
    setShownPath(pathname);
    setDrawerOpen(false);
    if (current && !openKeys.includes(current)) setOpenKeys(accordion ? [current] : initialOpen(openKeys, current));
  }

  // Closing by Escape or a tap outside puts focus back on the menu button that opened it.
  function closeDrawer() {
    setDrawerOpen(false);
    menuButton.current?.focus();
  }

  // While the drawer is open: Escape closes it, and focus moves into it.
  useEffect(() => {
    if (!drawerOpen) return;
    sidebarBox.current?.querySelector<HTMLElement>("a, button")?.focus();
    const button = menuButton.current;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setDrawerOpen(false);
      button?.focus();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [drawerOpen]);

  function setAndRememberCollapsed(next: boolean) {
    setCollapsed(next);
    writeCollapsed(browserStore(), next, scope);
  }

  function setAndRememberOpen(next: string[]) {
    setOpenKeys(next);
    writeOpen(browserStore(), next, scope);
  }

  function openMenu(button: HTMLButtonElement) {
    menuButton.current = button;
    setDrawerOpen(true);
  }

  const bottomNav = props.bottomNav.map((tab) => ({ ...tab, active: tab.active ?? isCurrent(pathname, tab.href) }));
  const activeLink = nav.find((link) => link.active);
  const title = props.title ?? activeLink?.children?.find((child) => child.active)?.label ?? activeLink?.label ?? props.schoolName;
  // The drawer is always full width; collapsing is a desktop choice.
  const showCollapsed = collapsed && !drawerLayout;

  return (
    <div className={styles.shell} data-theme={props.theme}>
      <div
        ref={sidebarBox}
        className={`${styles.sidebar} ${showCollapsed ? styles.sidebarCollapsed : ""} ${drawerOpen ? styles.sidebarOpen : ""} ${animate ? styles.animate : ""}`}
        // A closed drawer is off screen: keep it out of the keyboard order too.
        inert={drawerLayout && !drawerOpen}
      >
        <Sidebar
          schoolName={props.schoolName}
          logoUrl={props.logoUrl}
          user={props.user}
          links={nav}
          openKeys={openKeys}
          collapsed={showCollapsed}
          onToggleCollapse={drawerLayout ? undefined : () => setAndRememberCollapsed(!collapsed)}
          onToggleModule={(key) => setAndRememberOpen(accordion ? toggleOne(openKeys, key) : toggleOpen(openKeys, key))}
          onExpandTo={(key) => {
            setAndRememberCollapsed(false);
            if (!openKeys.includes(key)) setAndRememberOpen(accordion ? [key] : [...openKeys, key]);
          }}
          onNavigate={() => setDrawerOpen(false)}
          signOutAction={props.signOutAction}
          dark={props.sidebarTone === "dark"}
        />
      </div>
      {drawerOpen && <button type="button" className={styles.scrim} aria-label="Close menu" tabIndex={-1} onClick={closeDrawer} />}

      <div className={styles.main}>
        <div className={styles.desktopOnly}>
          <TopBar
            searchPlaceholder={props.searchPlaceholder}
            heading={props.schoolName}
            logoUrl={props.logoUrl}
            contextChip={props.contextChip}
            extras={props.topBarExtras}
            user={props.user}
            menuOpen={drawerOpen}
            onMenu={openMenu}
          />
        </div>

        <header className={`${styles.mobileHeader} ${styles.mobileOnly}`}>
          <button
            type="button"
            className={styles.iconButton}
            aria-label="Open menu"
            aria-expanded={drawerOpen}
            onClick={(event) => openMenu(event.currentTarget)}
          >
            <Icon name="menu" size={22} />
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
