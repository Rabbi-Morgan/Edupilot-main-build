// The signed-in app shell: collapsible sidebar, module toggles, who sees which menu items,
// and the school logo with its initials fallback. No database needed.
// The project's tests run in Node without a browser (no testing library, docs/DECISIONS.md),
// so the rules live in plain functions and the components are drawn to HTML and checked.
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { Sidebar, type SidebarLink } from "@/components/AppShell/Sidebar";
import {
  accordionOpen,
  COLLAPSED_KEY,
  currentModule,
  initialOpen,
  markActive,
  OPEN_KEY,
  readCollapsed,
  readOpen,
  toggleOne,
  toggleOpen,
  writeCollapsed,
  writeOpen,
  type KeyValueStore,
} from "@/components/AppShell/sidebar-state";
import { imageFailed, SchoolLogoView } from "@/components/SchoolLogo/SchoolLogo";
import { schoolInitials } from "@/components/SchoolLogo/initials";
import { bottomNavFor, menuFor } from "@/features/navigation/menu";
import type { Actor } from "@/features/permissions/actor";

// A stand-in for localStorage.
function fakeStore(initial: Record<string, string> = {}): KeyValueStore & { data: Record<string, string> } {
  const data = { ...initial };
  return { data, getItem: (k) => data[k] ?? null, setItem: (k, v) => void (data[k] = v) };
}

function person(permissions: string[], groups: string[] = ["class_teacher"]): Actor {
  return {
    sessionId: "s",
    userId: "u",
    schoolId: "school",
    fullName: "Test Person",
    email: "t@t.ng",
    schoolName: "Wakefield International School",
    groups: groups.map((key) => ({ key, name: key })),
    permissions: new Set(permissions),
    school: {
      status: "active",
      graceEndsOn: null,
      features: { gate: true, fees: true, payroll: false, idCards: true, landscapeCards: true, sms: true, parentPortal: true },
    },
  } as Actor;
}

const LINKS: SidebarLink[] = [
  { key: "home", href: "/", icon: "home", label: "Home" },
  {
    key: "results",
    href: "/results",
    icon: "results",
    label: "Results",
    children: [
      { href: "/results", label: "Score entry" },
      { href: "/results/approval", label: "Approval" },
    ],
  },
  {
    key: "calendar",
    href: "/calendar",
    icon: "calendar",
    label: "Calendar",
    children: [
      { href: "/calendar", label: "Month view" },
      { href: "/calendar/import", label: "Import" },
    ],
  },
];

function drawSidebar(props: { links?: SidebarLink[]; openKeys?: string[]; collapsed?: boolean }) {
  return renderToStaticMarkup(
    createElement(Sidebar, {
      schoolName: "Wakefield International School",
      logoUrl: null,
      user: { name: "Grace Adeyemi", role: "Director" },
      links: props.links ?? LINKS,
      openKeys: props.openKeys ?? [],
      collapsed: props.collapsed,
      onToggleCollapse: () => {},
      onToggleModule: () => {},
      onExpandTo: () => {},
    }),
  );
}

// The opening tag of the first element whose text includes `text` (for attribute checks).
function tagBefore(html: string, text: string, tag: string): string {
  const at = html.indexOf(text);
  const start = html.lastIndexOf(`<${tag}`, at);
  return html.slice(start, html.indexOf(">", start) + 1);
}

describe("collapse and expand", () => {
  it("is expanded by default and remembers the choice in edupilot.sidebar.collapsed", () => {
    const store = fakeStore();
    expect(COLLAPSED_KEY).toBe("edupilot.sidebar.collapsed");
    expect(readCollapsed(store)).toBe(false);
    writeCollapsed(store, true);
    expect(store.data[COLLAPSED_KEY]).toBe("true");
    expect(readCollapsed(store)).toBe(true);
    writeCollapsed(store, false);
    expect(readCollapsed(store)).toBe(false);
    expect(readCollapsed(fakeStore({ [COLLAPSED_KEY]: "yes" }))).toBe(false);
  });

  it("never breaks when storage is blocked", () => {
    const blocked: KeyValueStore = {
      getItem: () => {
        throw new Error("blocked");
      },
      setItem: () => {
        throw new Error("blocked");
      },
    };
    expect(readCollapsed(blocked)).toBe(false);
    expect(() => writeCollapsed(blocked, true)).not.toThrow();
    expect(readOpen(blocked)).toEqual([]);
    expect(readCollapsed(null)).toBe(false);
  });

  it("the button is named for what it does and says whether the sidebar is expanded", () => {
    const open = drawSidebar({});
    expect(tagBefore(open, 'aria-label="Collapse sidebar"', "button")).toContain('aria-expanded="true"');
    const closed = drawSidebar({ collapsed: true });
    expect(tagBefore(closed, 'aria-label="Expand sidebar"', "button")).toContain('aria-expanded="false"');
    expect(open).toMatch(/^<nav aria-label="Main menu"/);
  });

  it("collapsed: icons with their names as tooltips, the logo mark, and no open pages", () => {
    const html = drawSidebar({ collapsed: true, openKeys: ["results"] });
    for (const label of ["Home", "Results", "Calendar"]) {
      const tip = new RegExp(`<span role="tooltip" id="([^"]+)"[^>]*>${label}</span>`).exec(html);
      expect(tip, label).not.toBeNull();
      // The icon points at its tooltip, so hover and keyboard focus both show it.
      expect(html).toContain(`aria-describedby="${tip![1]}"`);
    }
    expect(html).toContain('role="img" aria-label="Wakefield International School"');
    expect(html).not.toContain('aria-expanded="true"');
    expect(drawSidebar({})).not.toContain('role="tooltip"');
  });
});

describe("module toggles", () => {
  it("a module with pages is a button with aria-expanded and aria-controls; its pages are a nested list", () => {
    const html = drawSidebar({ openKeys: ["results"] });
    const results = tagBefore(html, ">Results<", "button");
    expect(results).toContain('type="button"');
    expect(results).toContain('aria-expanded="true"');
    const controls = /aria-controls="([^"]+)"/.exec(results)![1];
    expect(html).toMatch(new RegExp(`<ul id="${controls}"[^>]*aria-label="Results pages"`));
    expect(html).toContain('href="/results/approval"');

    const calendar = tagBefore(html, ">Calendar<", "button");
    expect(calendar).toContain('aria-expanded="false"');
  });

  it("a module with no pages is a plain link with no chevron", () => {
    const html = drawSidebar({});
    const home = html.slice(html.lastIndexOf("<a", html.indexOf(">Home<")), html.indexOf("</a>", html.indexOf(">Home<")));
    expect(home).toContain('href="/"');
    expect(home.match(/<svg/g)).toHaveLength(1);
  });

  it("opening one module leaves the others as they were, and the choice is remembered", () => {
    let open = toggleOpen([], "results");
    open = toggleOpen(open, "calendar");
    expect(open).toEqual(["results", "calendar"]);
    open = toggleOpen(open, "results");
    expect(open).toEqual(["calendar"]);
    const store = fakeStore();
    writeOpen(store, open);
    expect(store.data[OPEN_KEY]).toBe('["calendar"]');
    expect(readOpen(store)).toEqual(["calendar"]);
    expect(readOpen(fakeStore({ [OPEN_KEY]: "not json" }))).toEqual([]);
    expect(readOpen(fakeStore({ [OPEN_KEY]: '{"a":1}' }))).toEqual([]);
  });

  it("remembers collapse and open modules per person (plan S20: persist per user)", () => {
    const store = fakeStore();
    writeCollapsed(store, true, "user-a");
    writeOpen(store, ["fees"], "user-a");
    expect(store.data[`${COLLAPSED_KEY}:user-a`]).toBe("true");
    expect(readCollapsed(store, "user-a")).toBe(true);
    expect(readOpen(store, "user-a")).toEqual(["fees"]);
    // Someone else on the same computer starts from the default.
    expect(readCollapsed(store, "user-b")).toBe(false);
    expect(readOpen(store, "user-b")).toEqual([]);
    expect(readCollapsed(store)).toBe(false);
  });

  it("the console accordion keeps one group open, opens the current page's group, and can close all", () => {
    let open = toggleOne([], "console-schools");
    expect(open).toEqual(["console-schools"]);
    open = toggleOne(open, "console-operations");
    expect(open).toEqual(["console-operations"]);
    expect(toggleOne(open, "console-operations")).toEqual([]);
    expect(accordionOpen(["console-operations", "x"], "console-schools")).toEqual(["console-schools"]);
    expect(accordionOpen(["console-operations", "x"], undefined)).toEqual(["console-operations"]);
    expect(accordionOpen([], undefined)).toEqual([]);
  });

  it("the current page's module opens on load, whatever was stored, with its page highlighted", () => {
    const marked = markActive(LINKS, "/calendar/import");
    expect(currentModule(marked)).toBe("calendar");
    expect(initialOpen(["results"], currentModule(marked))).toEqual(["results", "calendar"]);
    expect(initialOpen([], currentModule(marked))).toEqual(["calendar"]);
    // Only the closest page is current: Import, not also Month view.
    const calendar = marked.find((l) => l.key === "calendar")!;
    expect(calendar.children!.filter((c) => c.active).map((c) => c.label)).toEqual(["Import"]);

    const html = drawSidebar({ links: marked, openKeys: ["calendar"] });
    expect(tagBefore(html, ">Import<", "a")).toContain('aria-current="page"');
    expect(tagBefore(html, ">Month view<", "a")).not.toContain("aria-current");
  });
});

describe("who sees which items", () => {
  const hrefs = (links: ReturnType<typeof menuFor>) => links.flatMap((l) => [l.href, ...(l.children?.map((c) => c.href) ?? [])]);

  it("a teacher without access never gets setup, users, fees or promotion items", () => {
    const teacher = person(["scores.enter", "attendance.take"]);
    const links = menuFor(teacher);
    const all = hrefs(links);
    expect(links.map((l) => l.label)).toEqual(["Home", "Attendance", "Results", "Calendar", "Your sessions", "Password"]);
    for (const hidden of ["/setup/profile", "/access/users", "/fees", "/promotion", "/results/approval", "/attendance/corrections"]) {
      expect(all).not.toContain(hidden);
    }
    // Hidden items are not drawn at all.
    const html = drawSidebar({ links });
    expect(html).not.toContain("School setup");
    expect(html).not.toContain("/access/users");
    expect(html).not.toContain("Approval");
  });

  it("an Administrator gets the setup and users modules; a parent gets the parent menu", () => {
    const admin = person(["school.manage", "users.view", "audit.view", "pupils.view"], ["administrator"]);
    const labels = menuFor(admin).map((l) => l.label);
    expect(labels).toEqual(expect.arrayContaining(["School setup", "Users and access", "Pupils and families"]));
    expect(labels).not.toContain("Your sessions");

    const parent = person(["portal.view"], ["parent"]);
    expect(menuFor(parent).map((l) => l.href)).toEqual(["/parent", "/parent/attendance", "/parent/results", "/parent/fees", "/calendar", "/parent/notices", "/parent/more"]);
    expect(bottomNavFor(parent)).toHaveLength(5);
  });

  it("the phone bar holds at most five tabs, only ones the person may use", () => {
    const admin = person(["school.manage", "users.view", "audit.view", "pupils.view", "attendance.view", "attendance.gate"], ["administrator"]);
    const tabs = bottomNavFor(admin);
    expect(tabs).toHaveLength(5);
    expect(tabs[0].href).toBe("/");
    expect(bottomNavFor(person([])).map((t) => t.href)).toEqual(["/", "/calendar", "/account/sessions"]);
  });
});

describe("school logo", () => {
  it("shows the uploaded logo with the school's name as alt text and a fixed size", () => {
    const html = renderToStaticMarkup(createElement(SchoolLogoView, { name: "Wakefield International School", src: "/school/logo?v=5", size: 28 }));
    // React may put an image preload tag first; the logo is the <img> itself.
    expect(html).toMatch(/<img [^>]*src="\/school\/logo\?v=5"/);
    expect(html).toContain('src="/school/logo?v=5"');
    expect(html).toContain('alt="Wakefield International School"');
    expect(html).toContain('width="28"');
    expect(html).toContain('height="28"');
  });

  it("with no logo, a tile with up to three initials", () => {
    const html = renderToStaticMarkup(createElement(SchoolLogoView, { name: "Wakefield International School", src: null, size: 28 }));
    expect(html).not.toContain("<img");
    expect(html).toContain('role="img"');
    expect(html).toContain('aria-label="Wakefield International School"');
    expect(html).toContain(">WIS</span>");
    expect(html).toContain("width:28px");
    expect(schoolInitials("Wakefield International School")).toBe("WIS");
    expect(schoolInitials("Queen of the Rosary College, Onitsha")).toBe("QRC");
    expect(schoolInitials("Greenfield")).toBe("G");
    expect(schoolInitials("St. Mary's Academy")).toBe("SMA");
  });

  it("falls back to the initials when the image fails to load", () => {
    const html = renderToStaticMarkup(createElement(SchoolLogoView, { name: "Wakefield International School", src: "/school/logo?v=5", size: 28, failed: true }));
    expect(html).not.toContain("<img");
    expect(html).toContain(">WIS</span>");
    // A failure that happened before the page woke up is caught by checking the image.
    expect(imageFailed({ complete: true, naturalWidth: 0 })).toBe(true);
    expect(imageFailed({ complete: true, naturalWidth: 120 })).toBe(false);
    expect(imageFailed({ complete: false, naturalWidth: 0 })).toBe(false);
    expect(imageFailed(null)).toBe(false);
  });
});
