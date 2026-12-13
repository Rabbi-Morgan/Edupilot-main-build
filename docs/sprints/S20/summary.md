# S20 — Navigation: collapse, module toggle, school logo, console accordion

Goal (plan): the left pane behaves as designed in the school app and the console.

Most of S20 was already in place from the app-shell work (S2 sidebar, PR #2) and S19's navy
console sidebar. This sprint added what was missing.

## Already built before S20

- Collapse button on every desktop sidebar (72 px icon rail, tooltips, the school's logo mark).
- Module groups that open and close on click, with `aria-expanded`, `aria-controls`, real
  `<button>`s (Enter and Space work), and the closed lists out of the keyboard order.
- The school logo beside the school name in the top bar (S2 upload, initials tile fallback).
- The console's navy sidebar (`--console-sidebar-bg: #0f1b3d`).
- Reduced motion: no width or height animation (`prefers-reduced-motion`).

## Added in S20

- **Remembered per person.** Collapse and open modules were kept per browser. They are now kept
  per signed-in person on that browser: `edupilot.sidebar.collapsed:<user id>` (console:
  `console-<owner id>`). Two people sharing a school computer each keep their own.
  (`scopedKey`, `AppShell` `rememberAs`.)
- **Console accordion** (Figma 2173:1367). `AppShell accordion`: opening a group closes the
  others, pressing the open group closes it, and the current page's group opens on load and on
  every move to another group (`toggleOne`, `accordionOpen` in `sidebar-state.ts`). The school
  app keeps several modules open at once, as its Figma does.

Not stored on the server: a per-person key in the browser was enough for the plan's "persist
per user" and needs no table. Following a person to another device is in `docs/BACKLOG.md`.
