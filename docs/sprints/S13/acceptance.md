# S13 — acceptance steps

1. **All automated checks.** `npm run check`
   - `s13-dashboards` covers the plan's acceptance: each role sees only its own widgets (Director,
     Accountant, Administrator, Administration, class teacher, subject teacher, gate, parent) and
     the numbers match the attendance, results and fee records.
   - Also: a Director who teaches gets both; the register tile clears once confirmed; services
     refuse people without the permission; another school sees none of the numbers or names.
   - Vitest is blocked on this computer by Windows Application Control; GitHub CI runs it.

2. **Start the app.** `npm run dev`. No migrations this sprint.

3. **Director.** Sign in; the home opens. Check against the full pages:
   - Attendance today = Attendance monitor (present ÷ expected); gate numbers = gate scans.
   - Fees collected = Fees → collected this term, shown as a share of billed.
   - Pending approvals = classes ready on Results → Approval + transfers waiting + new applications
     + calendar events waiting.

4. **Accountant.** Tiles equal the four Fees tiles; the payments list equals "Awaiting
   confirmation"; no attendance or results anywhere.

5. **Administrator.** Absentees and the approval queue; no naira amount anywhere on the page.

6. **Administration.** Payments waiting show the "You can see these, not confirm them" note.

7. **Teachers.** A class teacher sees their own class only; confirm the register and the
   "Register to confirm" tile drops to 0. A subject teacher sees only their subject sheets.

8. **Parent and gate.** A parent lands on /parent; Gate Staff on /gate.
