# S13 Role dashboards: summary

Status: built; lint and types pass locally; tests run in GitHub CI. Details in where-to-edit,
acceptance and data-and-api.

## What was built
- `/` is now the home dashboard for staff (Figma A01 Home). Parents still open on `/parent`; Gate
  Staff with nothing else still open on `/gate`. "Home" is first in the menu and the phone tab bar.
- One page for everyone (owner's choice: combine by permission):
  - the four tiles follow the person's most senior role: Director → Accountant → Administrator →
    Administration → Class teacher → Subject teacher;
  - every section below shows only when the person's permissions allow it, and is loaded by the
    same service as its full page, so the numbers always match those pages;
  - anyone who teaches also gets "My classes today", whatever their senior role.
- **Director**: Total pupils (+ joined this term), Attendance today (% present, present / absent /
  late), Fees collected (share of this term's billed amount, owner's choice), Pending approvals;
  "Needs your attention" (classes ready to approve, transfers to confirm, new applications,
  calendar events) and "Today at the gate" (scanned in, late, not yet scanned). Button: Approve results.
- **Accountant**: Awaiting confirmation, Billed this term, Collected, Outstanding; payments awaiting
  confirmation (Confirm opens the invoice); term revenue by school level. Button: Record payment.
- **Administrator**: Absent today, Notice not yet sent, Results submitted, Calendar drafts;
  absentees with their caring message; approval queue. Never any fee figure. Button: Open attendance.
- **Administration**: Absent today, Notice not yet sent, Calendar drafts, Payments to confirm;
  absentees; approval queue; payments waiting with "You can see these, not confirm them".
  Button: Send absence notices (opens the absentees page).
- **Class teacher**: Register to confirm, Absent today (own class), Scores due, Report cards (own
  classes with every sheet submitted); "My classes today" (register, sheets owed, class comment)
  and "Absent from my class today" with the caring message status. Button: Take register.
- **Subject teacher**: Classes this term, Scores due, Submitted, Comments; "My classes today" and
  "Subject comments". Button: Enter scores.
- No new tables. `attendanceDay()` also counts gate scans; `absenceStatusesIn()` works inside a
  transaction so a class teacher sees messages for their own class only.

## Out of scope (BACKLOG)
The A15 report library (owner's choice), the top search bar, Export report, gate device status.

## Browser QA (qa-demo school, dropped afterwards)
Director: 4 pupils, 75% (3 present · 1 absent · 1 late), ₦0 collected "0% of billed" after issuing
4 invoices, 1 pending payment in "Needs your attention", gate 3 of 4 scanned, 1 late after 08:00.
Accountant: ₦740,000 billed, 4 invoices, ₦740,000 outstanding, 1 transfer awaiting, revenue by
level; no attendance. Class teacher: Primary 4A, 2 scores due, 0 of 1 report cards, Daniel absent
with "Not sent"; phone width checked. The register note was fixed to say the day ended when
registers closed on their own.
