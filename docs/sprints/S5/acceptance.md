# S5 — acceptance steps

Run these in PowerShell from the project folder. Expected results are under each step.

1. **All automated checks.** `npm run check`
   → Lint and type-check print no errors; every Vitest file passes. The S5 file is
   `s5-calendar`: a Class teacher and a Parent are refused all 10 calendar actions on the
   server; Administration cannot approve; approval and its audit records; edits going back to
   pending; who sees which event (staff, parents, levels); the CSV and .ics imports; open days;
   "calendar not used"; tenant isolation for `calendar_events` and `open_days`. The tests use
   the remote dev database and are slow; a run that fails with `Test timed out`,
   `CONNECTION_CLOSED` or `ENOTFOUND` is the network: run that file again.

2. **Start the app.** `npm run dev` → applies migrations 0011 and 0012 the first time.
   School setup → Terms and sessions should have the 2026/27 session (first term 14 Sep –
   11 Dec 2026).

3. **Import a 2026/27 term calendar.** Sign in as someone in **Administration** only.
   Calendar → **Import** → **Download template**. Keep its first-term rows (or type your own),
   save as CSV, upload, **Check events**.
   → "Read 8 events", 8 ready, a preview table with dates, types and times. Nothing is saved
   yet. Press **Import 8 events**.
   → "Imported 8 events. They wait in the Approval queue." The audit log shows "Imported 8
   events from …".

4. **Staff see it, pending.** Calendar → Month view, go to October and December 2026.
   → The events show as coloured pills with a dashed outline (pending). Calendar → Events →
   **Pending** lists them.

5. **A parent does not see unapproved events.** Sign in as someone only in the **Parent**
   group (a test account; parents get real sign-in in S11).
   → Calendar shows none of the imported events. Only Calendar and Your sessions are in the menu.

6. **Approve.** Sign in as the **Director / Head of School** → Calendar → **Approval** → tick
   all → **Approve selected**.
   → "Approved 8 events. Parents can see them now." Back as the parent: the events for parents
   show (not "Staff briefing", which is staff only; "First term exams" only if the parent's
   child is in Primary or Junior secondary).

7. **Add an event.** As Administration: **Add event** → PTA meeting, School event, 11 Dec,
   10:00 to 12:00, School hall, all parents → Save.
   → "It waits for approval before parents see it." As the Director: Add event → it is
   approved at once.

8. **Edit sends it back.** As Administration, change the place of an approved event.
   → It shows Pending again; the audit log shows the old and new place.

9. **.ics import.** Export a calendar from Google Calendar (Settings → Import & export →
   Export) and import the .ics file. → Events are read with their dates and times; a
   "Christmas break" or "Mid-term break" becomes a Holiday.

10. **Open days.** Calendar → **Open days**, October 2026.
    → 16 open days: weekdays in the term, without Independence Day and the mid-term break.
    School setup → **Calendar** → untick "Use the calendar for open days" → Save. Open days
    is now empty; tap a Saturday to mark it open. Tick the box again afterwards.

11. **Phone.** Narrow the browser to phone width → the month shows as an agenda (day headings
    and event cards); Calendar is in the bottom bar.
