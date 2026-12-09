# S8 — data and API

## Table added

### report_layouts

Tenant-scoped (`school_id`), with row-level security (a copy of the `school_notes` policy).
It grants select, insert, update and delete to `edupilot_app`, and has tenant-isolation tests
(in `tests/s8-reports.test.ts`, "tenant isolation").
- Created in `drizzle/0017_s8_report_cards.sql`.
- Grants, the policy, the seed function and `reports.print` are in `drizzle/0018_s8_rls.sql`.

| Column | Type | Notes |
|---|---|---|
| school_id | uuid | primary key (school_id, level) |
| level | text | primary / junior_secondary / senior_secondary |
| layout | text, default 'classic' | classic / subject_comments / landscape |
| updated_by | uuid FK → users (set null) | |
| updated_at | timestamptz | |

With no row, a level prints "classic". Early years always prints the early years card.

## Columns added

| Table | Column | Type | Notes |
|---|---|---|---|
| subjects | report_group | text, default '' | e.g. "Literacy"; '' = its own row |
| subjects | grade_only | boolean, default false | the grade only, left out of the pupil's average |
| school_profiles | head_name | text, default '' | printed under the Head of School signature |

## Permissions

| Key | Matrix label | Default groups |
|---|---|---|
| reports.print | Print report cards (new) | Administrator, Director, Management, Administration |

The following also see every class's cards:
- `results.approve` and `results.edit_any` holders;
- a class teacher (`scores.enter` plus class teacher of the arm), for their own arm only.

The report card settings use `school.manage`.

## Pages and routes

| Route | Permission | Figma |
|---|---|---|
| /results/reports?term= | as above (class teachers: their arms) | A07.13 |
| /results/reports/[armId]?term= | as above, for that arm | none (pupil list) |
| /print/report-cards?arm=&term=&pupil= | as above; the whole class only once approved | A07.3, A07.3b, A07.3c, A07.18 |
| /results/schemes/[level] (Report card section) | `school.manage` | none (DESIGN-GAPS #69) |

## Server actions (`src/features/reports/actions.ts`)

| Action | Permission | Audit record |
|---|---|---|
| saveReportSettingsAction | `school.manage` | `report_layout.saved` (old and new layout, per-subject group and grade only) |

`saveProfileAction` (S2) now also saves `headName`, audited with the other profile fields.

## For later sprints

- `getClassCards(actor, { armId, termId, pupilId })` in `src/features/reports/cards.ts`
  returns everything a card shows:
  - S9 hides it behind the fee block;
  - S11 shows it to parents through the result link (approved classes only: check `approval`).
- `attendanceTotalsIn(tx, …)` in `src/features/attendance/totals.ts` is the transaction
  version of `attendanceTotals`.
