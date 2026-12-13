# S20 — acceptance steps

Plan's acceptance: collapse and expand persist per user; opening one group closes the others in
the console; a school with a logo shows it in the top bar.

1. **Automated checks.** `npm run check`. `tests/app-shell.test.ts` covers per-person keys,
   the console accordion (one open, close all, current group on load) and the school app's
   independent modules.

2. **Per person.** Sign in to the school app, collapse the sidebar, open another page: it stays
   collapsed. Sign out, sign in as someone else on the same browser: their sidebar is expanded.

3. **Console accordion.** On /console/schools, Schools is open. Open Operations: Schools closes.
   Press Operations again: both are closed. Go to /console/operations: Operations is open.
   Tab to a group and press Enter: it opens; screen readers hear expanded / collapsed.

4. **School logo.** Setup → School profile → upload a logo. The top bar shows it before the
   school's name; a school without a logo shows its initials tile.

5. **Phone (375 px).** The menu button opens the drawer, full width, navy in the console, with
   the current group open; no sideways scroll.

Checked 2026-12-13 in the browser at 1440 and 375 px against a fresh database: all of the above.
