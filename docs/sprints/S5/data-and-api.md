# S5 — data and API

## Tables added

Tenant-scoped (`school_id`), with row-level security (copy of the `school_notes` policy),
select/insert/update/delete granted to `edupilot_app`, and tenant-isolation tests (in
`tests/s5-calendar.test.ts`, "tenant isolation"). Created in `drizzle/0011_s5_calendar.sql`;
grants, policies and the seed function in `drizzle/0012_s5_rls.sql`.

### calendar_events

| Column | Type | Notes |
|---|---|---|
| id, school_id | uuid | |
| title | text | |
| type | text | school_event / exam / fees / holiday / activity |
| starts_on, ends_on | date | a one-day event has ends_on = starts_on |
| start_time, end_time | text, default '' | "10:00"; empty = all day |
| place, notes | text, default '' | |
| for_staff, for_parents | boolean, default true | Figma "Who sees this" |
| levels | text[], default '{}' | level keys; empty = every level |
| status | text, default 'pending' | pending / approved. Parents see approved only |
| source | text, default 'manual' | manual / csv / ics |
| created_by, approved_by | uuid FK → users (set null) | |
| approved_at, created_at, updated_at | timestamptz | |

Indexes (school_id, starts_on) and (school_id, status).

### open_days

| Column | Type | Notes |
|---|---|---|
| school_id, day | uuid, date | primary key (school_id, day). Only used in "calendar not used" mode |
| created_at | timestamptz | |

### school_profiles (changed)

| Column | Type | Notes |
|---|---|---|
| calendar_used | boolean, default true | false = "calendar not used": open days are ticked by hand |

## Permissions

| Key | Matrix label | Default groups |
|---|---|---|
| calendar.staff | See staff calendar | every staff group: Administrator, Director, Management, Administration, Accountant, Registrar, Class Teacher, Subject Teacher, Gate Staff |
| calendar.manage | Manage calendar | Administrator, Administration, Director |
| calendar.approve | Approve calendar events | Director / Head of School, Administrator |

People without "See staff calendar" (Parent, Pupil) get the parent view. The open-days mode
switch uses `school.manage`.

## Pages and routes

| Route | Permission | Figma |
|---|---|---|
| /calendar | signed in (what you see depends on `calendar.staff`) | A13.d1 / A13.m1 |
| /calendar/events | signed in | A13 menu "Events" (agenda layout) |
| /calendar/new | `calendar.manage` | A13.d2 / A13.m2 |
| /calendar/[id] | `calendar.manage` | A13.d2 (filled in) |
| /calendar/approval | `calendar.approve` or `calendar.manage` (approving needs `calendar.approve`) | none (DESIGN-GAPS #53) |
| /calendar/import | `calendar.manage` | none (#54) |
| GET /calendar/import/template | `calendar.manage` | the CSV template |
| /calendar/open-days | `calendar.manage` | none (#55) |
| /setup/calendar | `school.manage` | none (#56) |

## Server actions (`src/features/calendar/actions.ts`)

| Action | Permission | Audit record |
|---|---|---|
| createEventAction | `calendar.manage` | `event.created` |
| updateEventAction | `calendar.manage` | `event.updated` (changed fields; status if it went back to pending) |
| deleteEventAction | `calendar.manage` | `event.deleted` (old details) |
| approveEventsAction | `calendar.approve` | `event.approved` (one per event) |
| checkCalendarImportAction | `calendar.manage` | — (nothing saved) |
| runCalendarImportAction | `calendar.manage` | `events.imported` (counts) |
| setCalendarUsedAction | `school.manage` | `calendar.mode_changed` |
| setOpenDayAction | `calendar.manage` | `open_day.added` / `open_day.removed` |

## For later sprints

`openDaysBetween(schoolId, from, to)` and `isOpenDay(schoolId, day)` in
`src/features/calendar/open-days.ts` are what S6 attendance uses. S10 reminders read approved,
non-holiday events from `calendar_events`.
