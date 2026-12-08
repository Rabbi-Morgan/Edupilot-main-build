# S5 Calendar — summary

Goal from the plan: "one school calendar, easy to load."

## What you have now

- **Calendar** in the left menu for **everyone signed in** (Month view, Events, and for
  people who manage it Approval, Import, Open days), and "Calendar" in the phone bottom bar.
- **Month view** (`/calendar`, Figma A13.d1): Monday-first grid, weekends shaded, today
  circled, each event a coloured pill by type, Previous / Next month and **Today**. On a phone
  the same month shows as an **agenda** (A13.m1): one heading per day, a card per event.
- **Five event types** (Figma's legend, your choice): School event, Exam or results, Fees,
  Holiday, Activity. **Holiday closes the school** for attendance.
- **Add event** (`/calendar/new`, A13.d2): title, type, date and optional last day, start and
  end time (empty = all day), place, notes, and **Who sees this**: all staff, all parents, and
  optionally only some levels (Primary, Junior secondary…). The "Coming up" card lists the next
  events. Click an event to edit or delete it.
- **Approval before parents see an event**:
  - "Manage calendar" (Administrator, Administration, Director) adds, edits and imports.
  - "Approve calendar events" (Director / Head of School, Administrator) approves on
    **Calendar → Approval**, one by one or several ticked at once.
  - An approver's own events are approved when saved. Anyone else's wait, and an edit by them
    puts an approved event back to pending.
- **Who sees what**:
  - **Staff** (every staff group, "See staff calendar") see every event; pending ones are
    outlined and tagged "Pending".
  - **Parents** (anyone without that permission) see only **approved** events meant for
    parents: events for every level, plus events for the level of their own child. A parent's
    child is found by the guardian email matching their sign-in email, until the S11 parent
    portal.
- **Import** (`/calendar/import`): the **CSV template** (download it; one row per event, a PDF
  calendar is typed in once) or an **.ics file** exported from Google Calendar, Outlook or Apple
  Calendar. Same steps as the pupil import: Check (nothing saved: ready, problems with row
  number, already in calendar, a preview) → Import. Bad CSV rows download as a CSV with a
  "problem" column. Types are read from the type column, or from words like "break", "exam",
  "sport". An Administration import waits for approval; an approver's import is approved.
- **Open days** (for S6 attendance):
  - Calendar used (default): Monday to Friday inside a term, minus approved Holiday events.
  - **Calendar not used**: School setup → **Calendar**, untick "Use the calendar for open
    days". Then **Calendar → Open days** is a month grid where each day is ticked open or
    closed by hand (a Saturday school day too).
  - Attendance in S6 will ask `openDaysBetween(school, from, to)`.
- **Every change is audited**: event added, changed (old and new values), approved, deleted,
  calendar imported (counts), open days mode changed, each open day ticked or unticked.

## Acceptance (from the plan)

"Import a 2026/27 term calendar file; an unapproved event is invisible to a parent." Covered
by `tests/s5-calendar.test.ts` ("import (acceptance…)") and browser steps 3–6 in
`acceptance.md`.

## Your answers that shaped this sprint

| Question | Your choice |
|---|---|
| Event types | Figma's five: School event, Exam or results, Fees, Holiday, Activity; open days are worked out, not a type |
| Approval | Two permissions: Manage calendar (Administrator, Administration, Director) and Approve calendar events (Director, Administrator); an approver's own events are approved on save |
| Parent view | One /calendar page; parents see approved events for them (all, or their child's level); staff see all with a Pending tag |
| Extras | Simple: no Repeats (start and end date instead), no notice sending (S10); "calendar not used" is a School setup switch with open days ticked by hand |

## What changed from Figma

- The New event form has no **Repeats** and no **Send a notice when saved** (your choice;
  notices come with S10). A multi-day event uses a last day instead.
- **Approval**, **Import**, **Open days** and the School setup **Calendar** tab have no Figma
  frames; they reuse the shared cards, Table, Checkbox and the month grid (DESIGN-GAPS #53–57).
- The top bar's "Online · synced 14:02" chip is not built (offline sync is S6/S15 work).

## Not done / open

- Calendar reminders (one week before, and on the Sunday of the event week): S10.
- Parents can sign in only from S11; until then the parent view is tested in the service and
  by giving a test account the Parent group.
- Repeating events, an iCal feed for phones to subscribe to, and printing the calendar: BACKLOG.
