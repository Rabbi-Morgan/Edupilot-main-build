# S6 — data and API

## Tables added

Tenant-scoped (`school_id`), with row-level security (copy of the `school_notes` policy),
select/insert/update/delete granted to `edupilot_app`, and tenant-isolation tests (in
`tests/s6-attendance.test.ts`, "tenant isolation"). Created in `drizzle/0013_s6_attendance.sql`;
grants, policies, the seed function and the new permissions in `drizzle/0014_s6_rls.sql`.

### attendance_marks

One row per pupil per day once anyone marks them. No row = absent.

| Column | Type | Notes |
|---|---|---|
| school_id | uuid | |
| pupil_id | uuid FK → pupils (cascade) | primary key (pupil_id, day) |
| day | date | the school's own date (its time zone) |
| class_arm_id | uuid FK → class_arms (set null) | the pupil's arm that day |
| morning, afternoon | boolean, default false | both = 1, one = 0.5, none = 0 |
| arrived_at, left_at | timestamptz | first scan-in; last scan-out |
| marked_by | uuid FK → users (set null) | last person to mark |
| updated_at | timestamptz | |

Index (school_id, day).

### class_registers

| Column | Type | Notes |
|---|---|---|
| school_id | uuid | |
| class_arm_id | uuid FK → class_arms (cascade) | primary key (class_arm_id, day) |
| day | date | |
| confirmed_by | uuid FK → users (set null) | |
| confirmed_at | timestamptz | |

A row means the class teacher confirmed. After "School day ends at", a register without a row
is **auto-confirmed**: worked out when read, not stored.

### attendance_corrections

| Column | Type | Notes |
|---|---|---|
| id, school_id | uuid | |
| pupil_id | uuid FK → pupils (cascade) | |
| day | date | |
| was, now | text | present / morning / afternoon / absent |
| reason | text | required |
| changed_by | uuid FK → users (set null) | |
| created_at | timestamptz | |

Index (school_id, created_at). The same change is also in the audit log.

### school_profiles (changed)

| Column | Type | Notes |
|---|---|---|
| time_zone | text, default 'Africa/Lagos' | "today" and times |
| late_after | text, default '08:00' | a scan-in after this is Late |
| day_ends_at | text, default '14:00' | scan-out before this = half day; registers auto-confirm after it |

## Permissions

| Key | Matrix label | Default groups |
|---|---|---|
| attendance.gate | Scan at the gate | Gate Staff, Administration, Administrator |
| attendance.take | Confirm class register (own classes only) | Class Teacher (removed from Gate Staff and Administration) |
| attendance.correct | Correct attendance | Administration, Management, Administrator |
| attendance.view | See attendance and absentees | Administration, Management, Administrator, Director |

The School setup Attendance tab uses `school.manage`.

## Pages and routes

| Route | Permission | Figma |
|---|---|---|
| /gate | `attendance.gate` | A06 Gate 1–4 (mobile) |
| /attendance | `attendance.view` | A06.5 / A06.m5 |
| /attendance/absentees | `attendance.view` | A06.8 / A06.m8 |
| GET /attendance/absentees/export?day= | `attendance.view` | the absentees as CSV |
| /attendance/register | `attendance.take`, own class arms | A06.7 / A06.m7 |
| /attendance/corrections | `attendance.correct` | A06.10 / A06.m10 |
| /attendance/corrections/new | `attendance.correct` | A06.11 / A06.m11 |
| /setup/attendance | `school.manage` | none (DESIGN-GAPS #60) |

## Server actions (`src/features/attendance/actions.ts`)

| Action | Permission | Audit record |
|---|---|---|
| lookupGateAction | `attendance.gate` | — (nothing saved) |
| recordGateScanAction | `attendance.gate` | — (each mark keeps marked_by and the time) |
| saveRegisterAction | `attendance.take`, own class arm | `register.saved` / `register.confirmed` (old and new mark per changed pupil) |
| correctAttendanceAction | `attendance.correct` | `attendance.corrected` (old mark; new mark and reason) |
| saveAttendanceSettingsAction | `school.manage` | `attendance.settings_changed` |

## For later sprints

- `attendanceTotals(schoolId, pupilIds, from, to)` in `src/features/attendance/totals.ts`
  gives open days and days present (halves counted) per pupil: S8 report cards, S11 parents.
- `attendanceDay(actor, day)` in `overview.ts` lists the absentees of a day: S10 absence
  messages.
