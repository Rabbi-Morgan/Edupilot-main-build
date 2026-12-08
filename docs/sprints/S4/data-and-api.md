# S4 — data and API

## Table added

Tenant-scoped (`school_id`), with row-level security (copy of the `school_notes` policy),
select/insert/update/delete granted to `edupilot_app`, and tenant-isolation tests (in
`tests/s4-admissions.test.ts`, "tenant isolation"). Created in `drizzle/0009_s4_admissions.sql`;
grants, policy and the seed function in `drizzle/0010_s4_rls.sql`.

### applications

| Column | Type | Notes |
|---|---|---|
| id, school_id | uuid | |
| reference | text, not null | APP-2026-0001; unique (school_id, reference) |
| source | text | office / online |
| status | text, default 'received' | received / test_scheduled / admitted / declined |
| first_name, last_name, date_of_birth, gender | | the child |
| class_id | uuid FK → classes (set null) | class applied for |
| class_name | text | copy of the class name, so the application still reads right if the class is renamed or removed |
| previous_school, home_address | text | |
| guardian_name, guardian_relationship, guardian_phone, guardian_email | text | phone stored as digits (0803…), as for guardians |
| start_date | date, null | preferred start; used as the admission date if none is chosen |
| test_at | timestamptz, null | entrance test or interview |
| test_result, notes | text | |
| decline_reason | text | |
| pupil_id | uuid FK → pupils (set null) | the pupil created on Admit |
| decided_at | timestamptz, null | when admitted or declined |
| created_at, updated_at | timestamptz | |

Indexes: (school_id, status), (school_id, guardian_phone).

### school_profiles (changed)

| Column | Type | Notes |
|---|---|---|
| applications_open | boolean, default false | the public form is off until switched on |
| applications_intro | text, default '' | welcome text on the public form |

## Permissions

| Key | Matrix label | Default groups |
|---|---|---|
| admissions.view | View applications | Director / Head of School, Administrator, Administration, Registrar |
| admissions.manage | Manage admissions | Administrator, Administration, Registrar |

Admit also needs `pupils.edit`, because it creates a pupil. The online form switch uses
`school.manage`.

## Pages and routes

| Route | Permission | Figma |
|---|---|---|
| /admissions | `admissions.view` | A11.d1 / A11.m1 |
| /admissions/new | `admissions.manage` | none (DESIGN-GAPS #48) |
| /admissions/[id] | `admissions.view` (buttons need `admissions.manage`) | A11.d2 / A11.m2 |
| /admissions/[id]/edit | `admissions.manage` | none (#48) |
| /setup/admissions | `school.manage` | none (#50) |
| /apply/[slug] | public (form must be switched on) | none (#47) |
| /apply/[slug]/done?ref=… | public | none (#47) |
| GET /apply/[slug]/logo | public | the school's logo for the public form |

## Server actions (`src/features/admissions/actions.ts`)

| Action | Permission | Audit record |
|---|---|---|
| createApplicationAction | `admissions.manage` | `application.created` |
| updateApplicationAction | `admissions.manage` | `application.updated` (changed fields only) |
| scheduleTestAction | `admissions.manage` | `application.test_scheduled` |
| saveAssessmentAction | `admissions.manage` | `application.assessment_saved` |
| admitApplicationAction | `admissions.manage` + `pupils.edit` | `application.admitted`, `pupil.created` |
| declineApplicationAction | `admissions.manage` | `application.declined` |
| reopenApplicationAction | `admissions.manage` | `application.reopened` |
| saveAdmissionSettingsAction | `school.manage` | `admissions.settings_changed` |
| submitApplicationAction | public (form on, limits) | `application.submitted` (actor = guardian name, no user) |

## Cross-school access

`findSchoolBySlug` in `src/features/admissions/public.ts` reads `schools` (id and name for one
exact slug) without a school set, because a family on the public form is not signed in. It is
marked "CROSS-SCHOOL ACCESS"; everything after it uses `withSchool()`.
