// The sidebar's rules with no React in them, so tests can check them directly:
// which link is the current page, which modules are open, and what the browser remembers.
import type { SidebarLink } from "./Sidebar";

// Remembered in this browser for whoever uses it (localStorage is per browser profile).
export const COLLAPSED_KEY = "edupilot.sidebar.collapsed";
export const OPEN_KEY = "edupilot.sidebar.open";

// The part of localStorage we use; tests pass a small fake.
export type KeyValueStore = Pick<Storage, "getItem" | "setItem">;

// localStorage can throw (private mode, storage full, blocked): the sidebar then just
// forgets, it never breaks the page.
function safeGet(store: KeyValueStore | null, key: string): string | null {
  try {
    return store?.getItem(key) ?? null;
  } catch {
    return null;
  }
}
function safeSet(store: KeyValueStore | null, key: string, value: string) {
  try {
    store?.setItem(key, value);
  } catch {
    // Nothing to do: the choice lasts until the page is reloaded.
  }
}

// Expanded unless this browser stored "true".
export function readCollapsed(store: KeyValueStore | null): boolean {
  return safeGet(store, COLLAPSED_KEY) === "true";
}
export function writeCollapsed(store: KeyValueStore | null, collapsed: boolean) {
  safeSet(store, COLLAPSED_KEY, String(collapsed));
}

// The keys of the modules left open. Anything that is not a list of strings is ignored.
export function readOpen(store: KeyValueStore | null): string[] {
  try {
    const value: unknown = JSON.parse(safeGet(store, OPEN_KEY) ?? "[]");
    return Array.isArray(value) ? value.filter((v): v is string => typeof v === "string") : [];
  } catch {
    return [];
  }
}
export function writeOpen(store: KeyValueStore | null, open: string[]) {
  safeSet(store, OPEN_KEY, JSON.stringify(open));
}

// What was stored, plus the module of the current page (always opened on load).
export function initialOpen(stored: string[], currentModule: string | undefined): string[] {
  return currentModule && !stored.includes(currentModule) ? [...stored, currentModule] : stored;
}

// Opens or closes one module; the others stay as they are.
export function toggleOpen(open: string[], key: string): string[] {
  return open.includes(key) ? open.filter((k) => k !== key) : [...open, key];
}

export function linkKey(link: SidebarLink): string {
  return link.key ?? link.href;
}

// "/access/users/123" counts as inside "/access/users"; "/" only matches itself. Links with
// a query ("/fees?tab=receipts") never match a path, so that module highlights its main page.
export function isCurrent(pathname: string, href: string): boolean {
  if (href === "/") return pathname === "/";
  return pathname === href || pathname.startsWith(`${href}/`);
}

// Marks the current module and, inside it, the one current page.
export function markActive(links: SidebarLink[], pathname: string): SidebarLink[] {
  return links.map((link) => {
    // Only the closest page is current: on /calendar/import that is "Import", not also
    // "Month view" (/calendar).
    const matches = link.children?.filter((child) => isCurrent(pathname, child.href)) ?? [];
    const closest = matches.reduce<string | undefined>((best, c) => (!best || c.href.length > best.length ? c.href : best), undefined);
    const children = link.children?.map((child) => ({ ...child, active: child.active ?? child.href === closest }));
    const childActive = children?.some((child) => child.active) ?? false;
    return { ...link, children, active: link.active ?? (childActive || isCurrent(pathname, link.href)) };
  });
}

// The module that holds the current page, if any.
export function currentModule(links: SidebarLink[]): string | undefined {
  const link = links.find((l) => l.active && l.children?.length);
  return link ? linkKey(link) : undefined;
}
