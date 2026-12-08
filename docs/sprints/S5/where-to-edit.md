# S5 — where to edit

| I want to change… | Edit this | Notes |
|---|---|---|
| Event types, their names and colours | `src/features/calendar/types.ts` → `EVENT_TYPES`; colours in `ui/calendar.module.css` (`.school_event`, `.exam`…) | Also the words the import understands: `TYPE_WORDS` |
| Event fields and their rules | `src/features/calendar/input.ts` → `cleanEvent`, `eventFromForm` | Form: `ui/EventForm.tsx` |
| Who sees which event (staff, parents, levels) | `src/features/calendar/events.ts` → `listEvents`, `parentLevels` | A parent's child = guardian email = sign-in email (until S11) |
| Approval rule (who is approved on save, edits back to pending) | `events.ts` → `approvalFields`, `updateEvent` | Queue screen `ui/ApprovalQueue.tsx` |
| CSV columns, template, accepted words | `src/features/calendar/import.ts` → `CALENDAR_COLUMNS`, `calendarTemplateCsv`, `readAudience`, `readLevels` | Screen `ui/ImportCalendar.tsx`; max `MAX_EVENTS` |
| Reading .ics files | `src/features/calendar/ics.ts` → `parseIcs` | All-day end dates are "the day after" in .ics; repeats are read as their first date |
| What an open day is | `src/features/calendar/open-days.ts` → `openDaysIn` | S6 attendance calls `openDaysBetween` / `isOpenDay` |
| "Calendar not used" switch | `open-days.ts` → `setCalendarUsed`; screen `ui/CalendarModeForm.tsx`, page `src/app/(app)/setup/calendar/page.tsx` | Stored on `school_profiles.calendar_used` |
| Month grid and agenda look | `ui/MonthGrid.tsx`, `ui/Agenda.tsx`, `ui/calendar.module.css` | Month maths: `src/features/calendar/month.ts` |
| Calendar pages | `src/app/(app)/calendar/` (page, events, new, [id], approval, import, open-days) | Header with month arrows: `ui/CalendarHeader.tsx` |
| Who may do what | Pages: `requireActor` / `requirePermission(...)`; services: `assertCan(...)` | `calendar.staff`, `calendar.manage`, `calendar.approve`; the open-days mode uses `school.manage` |
| Default groups for the calendar permissions | `edupilot_seed_school` in a **new** migration (copy `drizzle/0012_s5_rls.sql`) | Existing schools: the Permissions matrix |
| Menu links | `src/app/(app)/layout.tsx` → `calendarLink`, `bottomNavFor` | Setup tab: `src/features/setup/ui/SetupHeader.tsx` |
