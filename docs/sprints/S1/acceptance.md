# S1 — acceptance steps

Run these in PowerShell from the project folder. Expected results are under each step.
Use a real email address of yours for step 3; it is stored only in your database.

1. **All automated checks.** `npm run check`
   → Lint and type-check print no errors. Vitest prints `Test Files 6 passed` and
   `Tests 44 passed`. The S1 files are `s1-tenant-isolation`, `permissions` and `sign-in`.

2. **Start the app.** `npm run dev`
   → Applies migrations 0002 and 0003 the first time, then `Ready` at http://localhost:3000.

3. **Make yourself Administrator.** In a second PowerShell window:
   `npm run admin:create -- you@example.com "Your Name"`
   → `Your Name <you@example.com> is an Administrator of Wakefield International School.`

4. **Sign in with the code.** Open http://localhost:3000 → you are sent to `/sign-in`. Type your
   email, press **Send sign-in link**. Open http://localhost:3000/dev/mail in another tab (or
   look in the terminal) and type the 6-digit code.
   → "Welcome back, <first name>. Signed in as Administrator · Wakefield International School".

5. **Sign in with the link.** Sign out (icon next to your name, bottom left), ask again, and
   click the link in `/dev/mail`.
   → Same welcome screen. Clicking the same link a second time shows "That sign-in link has expired or was already used".

6. **Invite people.** Open dashboard → Users → **Invite user**. Invite:
   - a Director (tick *Director / Head of School*),
   - a Parent (tick *Parent*),
   - one person in two groups (tick *Class Teacher* and *Registrar*).
   Use addresses you can read, or made-up ones (their emails appear in `/dev/mail`).
   → Each appears with "Invite sent"; the audit log shows "Invited as …".

7. **Union of two groups.** Sign out; sign in as the Class Teacher + Registrar person.
   → Welcome says "Signed in as Class Teacher, Registrar". (Their combined permissions — view
   and edit pupils, take attendance, enter scores — are checked by the tests; those pages
   arrive in later sprints.)

8. **A Parent cannot open an admin page.** Sign in as the Parent, then type
   http://localhost:3000/access/users, then `/access/permissions`, then `/access/audit`.
   → Each time: "You do not have access to that page". The menu shows only "Your sessions".

9. **Director sees all users.** Sign in as the Director. Open Users and Groups.
   → Every person is listed, and every group shows its members. There is no Invite button,
   and the Permissions matrix shows ticks and "No" but cannot be changed.

10. **Administrator assigns groups.** As yourself: Users → **Manage** on someone → tick another
    group → **Save groups**.
    → Toast "Groups saved". Audit log: "Changed groups from … to …". Try to remove
    yourself from Administrator while you are the only one → "The school needs at least one
    Administrator. Add another first."

11. **Permissions matrix.** Permissions tab → untick a cell, tick it again.
    → Saves at once; each change is in the audit log. Fee and payment rows show a padlock and
    cannot be ticked. **Reset to default** asks first, then restores the defaults.

12. **Your sessions.** Sign in from a second browser. In the first, open Sessions.
    → Two devices; "This device" on the current one. **Sign out everywhere else** ends the other.

13. **Phone layout.** Make the window narrower than 768 px (or use the browser's device mode).
    → Bottom tabs; Users shows cards; Permissions shows one group at a time with group chips.

14. **Five wrong codes.** Ask for a sign-in email, type a wrong code five times.
    → "Too many wrong codes. Ask for a new sign-in email." The audit log shows a **Blocked** row.
