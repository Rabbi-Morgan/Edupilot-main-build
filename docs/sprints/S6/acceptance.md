# S6 — acceptance steps

Run these in PowerShell from the project folder. Expected results are under each step.
Attendance can only be marked on an **open day** (a weekday inside a term, not a holiday), so
try it on a school day or tick today open on Calendar → Open days.

1. **All automated checks.** `npm run check`
   → Lint and type-check print no errors; every Vitest file passes. The S6 file is
   `s6-attendance`: wrong groups are refused every attendance action on the server; the gate
   acceptance (family of three, one unticked); late; early scan-out = 0.5; scan-out after the
   end of day = 1; register save, confirm and auto-confirm; corrections; settings; tenant
   isolation for the three new tables. The tests use the remote dev database and are slow; a
   run that fails with `Test timed out`, `CONNECTION_CLOSED` or `ENOTFOUND` is the network:
   run that file again.

2. **Start the app.** `npm run dev` → applies migrations 0013 and 0014 the first time.
   School setup → **Attendance** shows Africa/Lagos, Late after 08:00, School day ends at 14:00.

3. **Set up a test family.** Make sure a family has three pupils at school (Pupils →
   Families), and that a staff account is in **Gate Staff** and one in **Class Teacher** and is
   the class teacher of one of the children's class arms (Staff → assignments).

4. **Scan a family of three, deselect one.** Sign in as the Gate Staff person on your phone.
   → You land on the gate scanner. Allow the camera and hold up the family card (or type one
   child's School ID and press **Find family**).
   → The three children are listed, all ticked. Untick one, press **Arrived (2)**.
   → Green screen with the two names and the time; "Scanned today" goes up by 2.

5. **See two present and one absent.** Sign in as Administration → **Attendance**.
   → Present 2 (more if others scanned), the gate feed lists the two; **Absentees** lists the
   unticked child as Absent with a **Correct** link.

6. **Early scan-out counts 0.5.** Before 14:00, scan the card again, leave one child ticked,
   press **Leaving (1)**.
   → "Left hh:mm · afternoon not counted (half day)". Absentees shows that child as
   "Morning only · 0.5".

7. **Class teacher confirms.** Sign in as the class teacher → **Class register**.
   → Gate scans are ticked with their time; Late and Half day · 0.5 tags. Tick a pupil with no
   scan, press **Confirm register**. → "Register confirmed"; the ticks are now read-only. The
   monitor shows the register as Confirmed. Other classes' registers are refused.

8. **Auto-confirm.** After 14:00 (or set "School day ends at" to a time that has passed), an
   unconfirmed register shows "Confirmed automatically" and cannot be changed.

9. **Correct a mark.** As Administration: Absentees → **Correct** on the unticked child →
   New mark Present, reason "Came late with a note" → **Save correction**.
   → Listed on Corrections (was Absent, now Present, reason, your name); the audit log shows
   "attendance.corrected". Gate Staff and the class teacher have no Corrections menu, and the
   page sends them to "no access".

10. **Speed on a phone.** Time steps 4 and 6 on a mid-range phone. On the dev database each
    step takes 10–20 s because every query crosses to the remote database; record the times in
    the sprint notes and repeat against the production database (S17).
