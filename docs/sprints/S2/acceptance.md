# S2 — acceptance steps

Run these in PowerShell from the project folder. Expected results are under each step.

1. **All automated checks.** `npm run check`
   → Lint and type-check print no errors. Vitest prints `Test Files 8 passed` and
   `Tests 90 passed`. The S2 files are `s2-tenant-isolation` (every new table, cross-school
   ids, school rename limited to its own row, defaults for a new school) and `s2-setup`
   (a Class teacher is refused all 14 setup changes on the server; profile, logo, terms,
   classes, subjects, grading and notification rules; audit records).
   The tests run against the remote dev database and take about 8–10 minutes.

2. **Start the app.** `npm run dev`
   → Applies migrations 0004, 0005 and 0006 the first time, then `Ready` at http://localhost:3000.

3. **Sign in as an Administrator** (as in S1). The left menu now starts with **School setup**;
   on a phone the bottom bar has **Setup**.

4. **Create the Wakefield profile.** School setup → School profile. Fill in Short name, Motto,
   Address, Phone, Email, and the Bank account (all three fields). Press **Save changes**.
   → Toast "School profile saved"; under the page "Last changed by <you> · Today, hh:mm".
   Users and access → Audit log shows "Changed school profile: …" with old and new values.

5. **Switch the theme and see the UI change.** On the same page pick **Teal**, then **Save changes**.
   → The Save button, the active tab, the active menu item and the top-bar chip turn teal on
   every page. Pick Indigo again to go back.

6. **Logo.** Press **Choose file** and pick a PNG, JPG or SVG under 2 MB.
   → It appears in the box straight away; Remove takes it away. A 3 MB file or a .gif is refused
   with a message.

7. **Session and term.** Terms and sessions → **New session**: name `2026/27`, first term
   14 Sep 2026 – 18 Dec 2026, second 11 Jan 2027 – 1 Apr 2027, third 26 Apr 2027 – 23 Jul 2027.
   → A "2026/27 session" card with three Upcoming terms (14, 12 and 13 weeks).
   Press **Open term** on the first term.
   → It shows Open, the session shows Active, and the top bar shows "2026/27 · First term".
   **Open term** on the third term now says "Close the open term first…".

8. **Create Primary 5 with arms A and B.** Classes and subjects → **Add class**: Class name
   `Primary 5`, Level Primary, Arms `A, B`.
   → The table shows Primary 5 · Primary · chips **5A** and **5B**. Add the subject Mathematics
   for Primary: it appears as a chip under PRIMARY.

9. **Grading rule.** Grading → change A's "From" to 71 and save.
   → "There is a gap between B (to 69) and A (from 71)." Nothing is saved. Put 70 back.

10. **Notification switches.** Notifications → untick "Results ready".
    → Still unticked after a reload; the audit log shows "Turned off “Results ready”".

11. **Server checks.** Sign in as someone who is only a Class Teacher and open
    http://localhost:3000/setup/profile.
    → "You do not have access to that page", and no School setup in the menu. In the
    Permissions matrix, the row "Manage school setup" is ticked for Administrator and Director.

12. **Phone.** Narrow the window below 768 px.
    → Profile shows the logo card first (A03.m1); terms and classes show as cards (A03.m2, A03.m3).
