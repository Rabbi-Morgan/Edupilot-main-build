# Data model

Every table except `schools` carries `school_id` and has a row-level security policy.
Migrations are in `drizzle/`. Table definitions are in `src/db/schema/`.

## Tables

| Table | Added in | Tenant scoped | RLS policy | Purpose |
|---|---|---|---|---|
| schools | S0 | is the tenant | `schools_current_school` (read own row only) | One row per school |
| school_notes | S0 | yes | `school_notes_current_school` | **REMOVABLE** example proving isolation |
| users | S1 | yes | `users_current_school` | People who can sign in to one school |
| groups | S1 | yes | `groups_current_school` | Permission groups (11 standard ones seeded per school) |
| user_groups | S1 | yes | `user_groups_current_school` | Who is in which group (a person can be in several) |
| group_permissions | S1 | yes | `group_permissions_current_school` | What each group may do (the Permissions matrix) |
| account_links | passwords | yes | `account_links_current_school` | Invitation (30 days) and password-reset (1 hour) links, hashed, once each |
| user_passwords | passwords | yes (no policy, **no grant**) | — | argon2id password hashes; the app's role cannot read them |
| sessions | S1 | yes | `sessions_current_school` | Signed-in devices |
| audit_log | S1 | yes | `audit_log_current_school` | Who did what, when, old and new value. Append-only |
| school_profiles | S2 | yes | `school_profiles_current_school` | One row per school: contact details, theme, bank account, logo |
| academic_sessions | S2 | yes | `academic_sessions_current_school` | School years, e.g. "2026/27" |
| terms | S2 | yes | `terms_current_school` | Three per session; upcoming / open / closed; one open per school |
| classes | S2 | yes | `classes_current_school` | "Primary 5", with a level |
| class_arms | S2 | yes | `class_arms_current_school` | Arms of a class: A, B (5A, 5B) |
| subjects | S2 | yes | `subjects_current_school` | Subjects offered per level |
| grade_bands | S2 | yes | `grade_bands_current_school` | School default grade bands (0–100, no gaps or overlaps) |
| rubric_levels | S2 | yes | `rubric_levels_current_school` | School default early-years rubric scale |
| notification_settings | S2 | yes | `notification_settings_current_school` | On/off per notification type; no row = on |
| families | S3 | yes | `families_current_school` | One per primary-guardian phone; holds the family QR token |
| guardians | S3 | yes | `guardians_current_school` | Parents and guardians of a family |
| pupils | S3 | yes | `pupils_current_school` | Pupil records with School ID, class arm, photo |
| pupil_subjects | S3 | yes | `pupil_subjects_current_school` | Subjects each pupil takes |
| staff | S3 | yes | `staff_current_school` | Staff records (no pay yet) |
| arm_class_teachers | S3 | yes | `arm_class_teachers_current_school` | Class teacher of each arm |
| subject_teachers | S3 | yes | `subject_teachers_current_school` | Teacher of each subject in each arm |
| applications | S4 | yes | `applications_current_school` | Admissions: office and online applications, Received → Test scheduled → Admitted / Declined |
| calendar_events | S5 | yes | `calendar_events_current_school` | Calendar events: type, dates, who sees it, pending / approved |
| open_days | S5 | yes | `open_days_current_school` | Open days ticked by hand when the school does not use the calendar |

### schools

| Column | Type | Notes |
|---|---|---|
| id | uuid, primary key | `gen_random_uuid()` |
| name | text, not null | e.g. "Wakefield International School" |
| slug | text, not null, unique | short name for URLs, e.g. `wakefield` |
| created_at | timestamptz, not null | defaults to now() |

Seed: Wakefield International School (`wakefield`), inserted by `drizzle/0000_init.sql`.

### school_notes (REMOVABLE)

| Column | Type | Notes |
|---|---|---|
| id | uuid, primary key | |
| school_id | uuid, not null | FK → schools.id, on delete cascade; indexed |
| body | text, not null | |
| created_at | timestamptz, not null | defaults to now() |

### users (S1)

| Column | Type | Notes |
|---|---|---|
| id | uuid, primary key | |
| school_id | uuid, not null | FK → schools.id, cascade |
| email | text, not null | stored lower-case; unique per school (`users_school_email_unique`); indexed for sign-in |
| username | text, not null | lower case, 3–30 of a–z 0–9 . _ -, never "@"; unique per school (`users_school_username_unique`). Existing people got the part of their email before "@" (migration 0036) |
| full_name | text, not null | |
| status | text, not null | `invited` (default, no password yet) · `active` (has a password) · `disabled` (cannot sign in) |
| failed_sign_ins | smallint, not null | wrong passwords in a row; at 10 the account locks |
| locked_until | timestamptz | locked until then (15 minutes); shown to the Administrator as "Locked" |
| last_sign_in_at | timestamptz | |
| created_at | timestamptz, not null | |

The same email may exist at two schools (two separate accounts, each with its own password). If
one identifier and password open accounts at two schools, the sign-in page asks which school.

### groups (S1)

| Column | Type | Notes |
|---|---|---|
| id | uuid, primary key | |
| school_id | uuid, not null | FK → schools.id, cascade |
| key | text, not null | stable code name, e.g. `class_teacher`; unique per school |
| name | text, not null | shown on screen, e.g. "Class Teacher" |
| created_at | timestamptz, not null | |

### user_groups (S1)

`school_id`, `user_id` (FK users, cascade), `group_id` (FK groups, cascade), `created_at`.
Primary key (`user_id`, `group_id`).

### group_permissions (S1)

`school_id`, `group_id` (FK groups, cascade), `permission` (text, a key from
`src/features/permissions/catalogue.ts`). Primary key (`group_id`, `permission`).
A person may do something if **any** of their groups has the permission (the union).

### account_links (passwords, 2026-12-10)

| Column | Type | Notes |
|---|---|---|
| id | uuid, primary key | |
| school_id, user_id | uuid, not null | FKs, cascade |
| kind | text, not null | `invitation` (30 days) or `reset` (1 hour) |
| token_hash | text, not null, unique | sha256 of a 32-byte random token; the token is only in the email |
| expires_at | timestamptz, not null | |
| used_at | timestamptz | set when the person presses the button (never on opening the page) |
| revoked_at | timestamptz | set when a newer link of the same kind is sent, or a password is set |
| created_by | uuid | the Administrator who sent an invitation (empty for a reset) |
| created_at | timestamptz, not null | |

### user_passwords (passwords, 2026-12-10)

`user_id` (primary key, FK users, cascade), `school_id`, `hash` (argon2id in PHC text:
`$argon2id$v=19$m=19456,t=2,p=1$<salt>$<hash>`), `changed_at`. Row-level security on with no
policy and no grant for `edupilot_app` (migration 0038), so only the sign-in code on the owner
connection reads it. `sign_in_tokens` (S1, emailed links and codes) was dropped in 0037.

### sessions (S1)

| Column | Type | Notes |
|---|---|---|
| id | uuid, primary key | |
| school_id, user_id | uuid, not null | FKs, cascade |
| token_hash | text, not null, unique | sha256 of the cookie value |
| device | text, not null | e.g. "Chrome on Windows" |
| created_at, last_seen_at | timestamptz, not null | `last_seen_at` updated at most once an hour |
| expires_at | timestamptz, not null | 30 days after last use (sliding) |
| revoked_at | timestamptz | set on sign-out |

### audit_log (S1)

| Column | Type | Notes |
|---|---|---|
| id | uuid, primary key | |
| school_id | uuid, not null | FK → schools.id, cascade; index (`school_id`, `created_at`) |
| actor_user_id | uuid | FK → users.id, **set null** on delete, so the entry outlives the person |
| actor_name | text, not null | name at the time, e.g. "Grace Adeyemi", "Setup command", "Unknown" |
| action | text, not null | area + verb, e.g. `auth.signed_in`, `user.groups_changed`, `permission.changed` |
| summary | text, not null | the sentence shown in the Action column |
| record_type, record_id, record_label | text | what was changed, e.g. `user`, its id, "Dara Director" |
| old_value, new_value | jsonb | before and after |
| source | text, not null | "School app" (default) or "Command line" |
| result | text, not null | `done` or `blocked` (e.g. 5 wrong codes) |
| created_at | timestamptz, not null | |

### school_profiles (S2)

| Column | Type | Notes |
|---|---|---|
| school_id | uuid, primary key | FK → schools.id, cascade. The school's name stays on `schools.name` |
| short_name, motto, school_type, address, phone, email, website | text, not null, default '' | Figma A03.1 "School identity" |
| theme | text, not null, default 'indigo' | indigo / teal / rose (`src/features/setup/themes.ts`) |
| bank_name, bank_account_name, bank_account_number | text, not null, default '' | All three or none; number digits only |
| logo | bytea | PNG, JPEG or SVG, max 2 MB; served by `GET /school/logo` |
| logo_type | text | MIME type found from the bytes; null = no logo |
| logo_updated_at, updated_at | timestamptz | |

### academic_sessions (S2)

| Column | Type | Notes |
|---|---|---|
| id | uuid, primary key | |
| school_id | uuid, not null | FK → schools.id, cascade |
| name | text, not null | unique per school |
| created_at | timestamptz, not null | |

### terms (S2)

| Column | Type | Notes |
|---|---|---|
| id | uuid, primary key | |
| school_id | uuid, not null | FK → schools.id, cascade; index |
| session_id | uuid, not null | FK → academic_sessions.id, cascade |
| number | integer, not null | 1–3; unique per session |
| opens_on, closes_on | date, not null | terms never overlap (checked in `terms.ts`) |
| status | text, not null, default 'upcoming' | upcoming / open / closed; unique partial index `terms_one_open_per_school` where status = 'open' |
| closed_at, created_at | timestamptz | |

### classes, class_arms, subjects (S2)

| Table | Columns | Unique |
|---|---|---|
| classes | id, school_id, name, level (early_years / primary / junior_secondary / senior_secondary) | (school_id, name) |
| class_arms | id, school_id, class_id (FK → classes, cascade), name | (class_id, name) |
| subjects | id, school_id, name, level | (school_id, level, name) |

### grade_bands, rubric_levels (S2)

| Table | Columns | Unique |
|---|---|---|
| grade_bands | id, school_id, grade, min_score, max_score (integers 0–100), remark | (school_id, grade) |
| rubric_levels | id, school_id, position (1 = lowest), label, meaning | (school_id, position) |

### notification_settings (S2)

| Column | Type | Notes |
|---|---|---|
| school_id, type | primary key | type from `src/features/setup/notification-types.ts` |
| enabled | boolean, not null, default true | |
| updated_at | timestamptz | |

### families, guardians (S3)

| Table | Columns | Unique / notes |
|---|---|---|
| families | id, school_id, name ("Okafor family"), qr_token (random, base64url), created_at | qr_token unique. Family QR holds `FAMILY:<qr_token>` |
| guardians | id, school_id, family_id (FK → families, cascade), full_name, relationship, phone (digits, 0803…), email, is_primary, created_at | index (school_id, phone). One primary per family (enforced in `families.ts`); a phone belongs to one family |

### pupils, pupil_subjects (S3)

| Column | Type | Notes |
|---|---|---|
| id, school_id | uuid | |
| admission_number | text, not null | School ID, e.g. WIS/2026/0413; unique (school_id, admission_number) |
| first_name, last_name | text | |
| date_of_birth, admission_date | date | |
| gender | text | female / male |
| class_arm_id | uuid FK → class_arms (set null) | |
| home_address | text | |
| status | text, default 'active' | active / withdrawn. "New" is worked out (admitted since the open term began) |
| family_id | uuid FK → families | |
| photo, photo_updated_at | bytea (≤ 200 KB JPEG/PNG), timestamptz | |
| created_at, updated_at | timestamptz | |

`pupil_subjects`: school_id, pupil_id (cascade), subject_id (cascade); primary key (pupil_id, subject_id).

### staff, arm_class_teachers, subject_teachers (S3)

| Table | Columns | Unique / notes |
|---|---|---|
| staff | id, school_id, full_name, category (teaching / administration / gate_security / drivers_support), position, phone, email, status (active / on_leave / left), user_id (FK → users, set null), created_at, updated_at; S23: staff_number (WIS-S-0001), start_date, employment_type (full_time / part_time / contract), photo (bytea), photo_updated_at | user_id unique (one staff record per sign-in account); (school_id, staff_number) unique |
| arm_class_teachers | class_arm_id (primary key, cascade), school_id, staff_id (cascade) | one class teacher per arm |
| subject_teachers | id, school_id, staff_id, subject_id, class_arm_id (all cascade) | unique (subject_id, class_arm_id): one teacher per subject per arm |

### applications (S4)

| Column | Type | Notes |
|---|---|---|
| id, school_id | uuid | |
| reference | text | APP-2026-0001; unique (school_id, reference) |
| source | text | office / online |
| status | text, default 'received' | received / test_scheduled / admitted / declined |
| first_name, last_name, date_of_birth, gender, previous_school, home_address | | the child |
| class_id, class_name | uuid FK → classes (set null), text | class applied for; the name is copied so it still reads right later |
| guardian_name, guardian_relationship, guardian_phone (digits), guardian_email | text | |
| start_date | date, null | preferred start; the default admission date |
| test_at, test_result, notes, decline_reason | | the assessment and decision |
| pupil_id | uuid FK → pupils (set null) | the pupil made on Admit |
| decided_at, created_at, updated_at | timestamptz | |

Indexes (school_id, status) and (school_id, guardian_phone). `school_profiles` gained
`applications_open` (boolean, default false) and `applications_intro` (text) in S4.

### calendar_events, open_days (S5)

| Table | Columns | Notes |
|---|---|---|
| calendar_events | id, school_id, title, type (school_event / exam / fees / holiday / activity), starts_on, ends_on, start_time, end_time ('' = all day), place, notes, for_staff, for_parents, levels (text[], empty = every level), status (pending / approved), source (manual / csv / ics), created_by, approved_by (FK → users, set null), approved_at, created_at, updated_at | indexes (school_id, starts_on), (school_id, status). Parents see approved events only |
| open_days | school_id, day (primary key together), created_at | used only when `school_profiles.calendar_used` is false |

`school_profiles` gained `calendar_used` (boolean, default true) in S5.

### attendance_marks, class_registers, attendance_corrections (S6)

| Table | Columns | Notes |
|---|---|---|
| attendance_marks | school_id, pupil_id (FK → pupils, cascade), day (primary key together with pupil_id), class_arm_id (FK → class_arms, set null), morning, afternoon (boolean, default false), arrived_at, left_at (timestamptz), marked_by (FK → users, set null), updated_at | index (school_id, day). No row = absent. Day value: both halves 1, one half 0.5 |
| class_registers | school_id, class_arm_id (FK, cascade), day (primary key together), confirmed_by (FK → users, set null), confirmed_at | a row = the class teacher confirmed. After "School day ends at" an unconfirmed register counts as auto-confirmed (worked out, not stored) |
| attendance_corrections | id, school_id, pupil_id (FK, cascade), day, was, now (present / morning / afternoon / absent), reason, changed_by (FK → users, set null), created_at | index (school_id, created_at). Also written to the audit log |

`school_profiles` gained `time_zone` (default 'Africa/Lagos'), `late_after` (default '08:00') and `day_ends_at` (default '14:00') in S6.

### report_schemes, term_schemes, subject_results, result_sheets, class_approvals, pupil_comments, result_history (S7)

| Table | Columns | Notes |
|---|---|---|
| report_schemes | school_id, level (primary key together), components (jsonb `[{key, name, max}]`, maxes add up to 100), bands (jsonb `[{grade, min, max, remark}]`), pass_mark (default 40), updated_by, updated_at | no row = the defaults in `schemes.ts`; early years has none (rubric levels) |
| term_schemes | school_id, term_id (FK, cascade), level (primary key together), components, bands, pass_mark | copy of the level's scheme, made when the term's first sheet of that level is saved |
| subject_results | school_id, term_id, pupil_id, subject_id (primary key together; FKs cascade), class_arm_id (FK, set null), marks (jsonb `{key: number}`), rubric_level, comment, updated_by, updated_at | index (school_id, term_id, class_arm_id) |
| result_sheets | school_id, term_id, class_arm_id, subject_id (primary key together), status (draft / submitted), submitted_by, submitted_at | no row = not started |
| class_approvals | school_id, term_id, class_arm_id (primary key together), approved_by, approved_at | a row = approved; deleted by reopen or an edit after approval |
| pupil_comments | school_id, term_id, pupil_id (primary key together), class_teacher_comment, head_comment, updated_by, updated_at | |
| result_history | id, school_id, term_id, class_arm_id, action (submitted / approved / reopened / edited), detail, by_user, created_at | approval history on the class page |

### report_layouts (S8)

| Table | Columns | Notes |
|---|---|---|
| report_layouts | school_id, level (primary key together), layout (classic / subject_comments / landscape, default classic), updated_by, updated_at | no row = classic; early years always prints the early years card |

`subjects` gained `report_group` (text, default '') and `grade_only` (boolean, default false), and `school_profiles` gained `head_name` (text, default '') in S8.

### fee_items, invoices, invoice_lines, payments, instalment_plans, fee_block_overrides (S9)

| Table | Columns | Notes |
|---|---|---|
| fee_items | id, school_id, name, category, amount (naira), blocks_access, applies_to (all / levels / classes / pupils), targets text[], schedule (term / session / once), allow_instalments, status (active / draft), updated_by, created_at, updated_at | nothing predefined |
| invoices | id, school_id, pupil_id, term_id, number (INV-1001), issued_on, due_on, issued_by, created_at | unique (pupil_id, term_id) and (school_id, number) |
| invoice_lines | id, school_id, invoice_id, fee_item_id, kind (fee / adjustment), name, amount, blocks_access, allow_instalments, adjustment_type, adjusts_line_id, reason, created_by, created_at | snapshot; never edited |
| payments | id, school_id, invoice_id, reference, claimed_amount, transfer_date, status (claimed / confirmed / rejected / reversed), confirmed_amount, receipt_number, note, recorded_by/at, decided_by/at, reversed_by/at | reference unique (lower case) among non-rejected; only confirmed_amount counts |
| instalment_plans | invoice_id (PK), school_id, instalments jsonb [{dueOn, amount}], approved_by, approved_at | |
| fee_block_overrides | id, school_id, pupil_id, reason, expires_on (null = no last day), created_by, created_at | |

`school_profiles` gained `fee_block_weeks` (default 6) and `invoice_due_days` (default 14) in S9. Details: `docs/sprints/S9/data-and-api.md`.

### messages, broadcasts, messaging_channels (S10)

| Table | Columns | Notes |
|---|---|---|
| messages | id, school_id, type, channel (email / sms / whatsapp), recipient, recipient_name, guardian_id, pupil_id, broadcast_id, subject, body, html, dedupe_key, status (queued / sending / sent / failed / skipped), attempts, next_attempt_at, locked_at, last_error, sent_at, created_by, created_at | the queue and the delivery log; dedupe_key unique per school |
| broadcasts | id, school_id, title, body, audience (all / levels / classes), targets text[], channels text[], recipients, sent_by, created_at | important notices |
| messaging_channels | school_id (PK), sms_enabled, whatsapp_enabled, api_key_encrypted, sender_id, updated_by, updated_at | the school's Termii account; key encrypted with SECRETS_KEY |

`school_profiles` gained `absence_send_at` (default '10:30') in S10. Details: `docs/sprints/S10/data-and-api.md`.

### result_links, result_link_events (S11)

| Table | Columns | Notes |
|---|---|---|
| result_links | id, school_id, pupil_id, term_id, token_hash (unique), token_encrypted, expires_on, failed_attempts, locked_at, revoked_at, open_count, last_opened_at, created_by, created_at | a parent's link to one report card; looked up by token hash (CROSS-SCHOOL in `result-links/viewer.ts`) |
| result_link_events | id, school_id, link_id, event, by_user_id, by_name, detail, created_at | created / shared / opened / wrong_digits / locked / unlocked / revoked / fee_blocked |

Parents have no table of their own: a Parent-group user sees pupils whose family has a guardian with the same email. Details: `docs/sprints/S11/data-and-api.md`.

### vehicles, bus_crew, transport_zones, routes, route_stops, transport_assignments, transport_changes (S12)

| Table | Columns | Notes |
|---|---|---|
| vehicles | id, school_id, plate (unique), capacity, make_model, status, last_service_on, created_at, updated_at | a bus |
| bus_crew | id, school_id, staff_id (unique), role (driver / assistant), licence_expires_on, vehicle_id, created_at | drivers and assistants are staff records (category drivers_support) |
| transport_zones | id, school_id, name (unique), fee_per_term, created_at, updated_at | fee goes on the invoice as "Transport · <zone>" |
| routes | id, school_id, name (unique), vehicle_id, created_at, updated_at | one bus per route |
| route_stops | id, school_id, route_id, zone_id, name, position, morning_at, afternoon_at, created_at | ordered stops, each in a zone |
| transport_assignments | id, school_id, pupil_id, route_id, stop_id, term_id, effective_on, status, ended_on, created_by, created_at | one active row per pupil; moves end the old row |
| transport_changes | id, school_id, pupil_id, kind (join / leave), route_name, effective_on, amount (signed), reason, invoice_line_id, entered_by, entered_by_name, created_at | the Accountant's mid-term charges and credits |

`school_profiles` gained `bus_mid_term_rule` (full_term / manual) in S12. Details: `docs/sprints/S12/data-and-api.md`.

### Role dashboards (S13)

No tables: the home dashboard reads the attendance, results, admissions, calendar and fee tables through their own services. Details: `docs/sprints/S13/data-and-api.md`.

### Edupilot Practice: practice_accounts, practice_sessions, practice_tokens, practice_formats, practice_passages, practice_imports, practice_questions, practice_answers, practice_reports, practice_school_links (S15)

**Central data, not tenant data**: the question bank belongs to the Edupilot practice team, so
these tables have no school_id (owner's choice, S15). RLS is on with no policy and no grant to
`edupilot_app`, so the school app's role cannot read them. `practice_accounts.school_id` and
`pupil_id` are set only for pupils who arrive from a school; only the name and class are copied.
Details: `docs/sprints/S15/data-and-api.md`.

### Mock exams: practice_mocks, practice_code_batches, practice_codes, practice_attempts, practice_attempt_answers (S16)

Central practice data like S15 (no school_id, RLS on, no grant). Codes are stored only as a
sha256 hash. One attempt per learner and mock (unique key); `ends_at` is the timer.
Details: `docs/sprints/S16/data-and-api.md`.

### mock_results (S16)

**Tenant table.** A linked pupil's finished mock, copied from Practice inside the school's
`withSchool` transaction (`src/features/practice/sync.ts`): pupil, class arm, attempt id
(unique, so a copy is never doubled), exam, subject, mock title, score, total, weak topics,
tab leaves, minutes used, sat at. RLS policy copied from school_notes; `edupilot_app` may
SELECT, INSERT and DELETE. Parents see their own child's rows; staff see rows by report-card
access (`src/features/mock-results/service.ts`).

### promotion_rules, promotion_steps, promotion_runs, promotion_pupils, promotion_arm_reviews (S14)

**Tenant tables** (RLS policy copied from school_notes, grants to `edupilot_app`). Rules per
level (pass mark, required subjects); where each class moves to (or graduates); one run per
session (draft, applied, locked); one row per pupil with the yearly average, terms used,
suggestion, the Director's decision and reason, the next arm, and what the pupil was before
apply (for undo); which arms were confirmed. `pupils.status` can now be `graduated`.
Results keep `subject_results.class_arm_id`, so a class move never changes history.
Details: `docs/sprints/S14/data-and-api.md`.

### import_batches, history_results (S17)

**Tenant tables** (RLS policy copied from school_notes). One row per past-results import: file
name, the file itself (to download again), accepted and rejected counts, committed or undone,
who and when. `history_results` holds one imported score per pupil, session, term and subject
(class, score, grade, comment as they were); deleting a batch's rows is the undo. Kept apart
from `subject_results`, so old sessions never mix with live score sheets, report cards or
promotion. `edupilot_app` may SELECT, INSERT, UPDATE batches and SELECT, INSERT, DELETE results.

### rate_limit_hits, app_errors, job_runs (S17)

**Central operations tables** (no school_id): RLS on with no policy and no grant to
`edupilot_app`; used on the owner connection, marked "CENTRAL OPERATIONS DATA".
`rate_limit_hits`: a hashed key (never an email or IP) with a window start and a count.
`app_errors`: server errors (place with ids removed, first line of the message, fingerprint,
whether an alert email went out). `job_runs`: when each scheduled job last finished
(`/health/check` reads the tick's). Details: `docs/sprints/S17/data-and-api.md`.

### pay_records, payroll_runs, payroll_lines (S23)

Tenant tables (RLS, isolation test). Whole naira, as fees. App role: SELECT, INSERT, UPDATE.

| Table | Columns | Notes |
|---|---|---|
| pay_records | id, school_id, staff_id (cascade, unique), basic_salary (> 0), allowances (jsonb [{name, amount}]), pay_day, bank_name, account_number, account_name, updated_at | one per staff member; account shown masked everywhere else |
| payroll_runs | id, school_id, month (first day), status (draft / paid), prepared_by, paid_at, created_at | unique (school_id, month); a paid run is locked |
| payroll_lines | id, school_id, run_id (cascade), staff_id (set null), staff_name, position, email, bank_name, account_number, account_name, basic_salary, allowances, deductions (jsonb, typed in the run), net_pay, status (unpaid / paid / held), paid_at | copied from the pay record when the run starts, so later changes never alter a past run |

`id_cards` (S21) also holds staff cards: `pupil_id` or `staff_id`, exactly one (check); one live card each.

### signatures, class_approvals signature columns (S22)

`signatures` (tenant): "My signature" images (PNG, at most 60 KB). Every save inserts a row; the
app's role has SELECT and INSERT only, so a signature frozen onto approved cards never changes.
`class_approvals.class_teacher_signature_id` and `director_signature_id`: the rows frozen when
the class was approved; reopening deletes the approval and with it the signatures.

### id_cards, school_profiles.id_card_design (S21)

`id_cards` (tenant): one row per pupil ID card ever issued: pupil, `qr_token` (random, unique;
the gate reads "PUPIL:<token>"), `replaces_id` (the lost card it replaced), `cancelled_at` (set
when reported lost; the gate refuses it), print count and last print (when, who). At most one
uncancelled card per pupil (partial unique index). Grants: SELECT, INSERT, UPDATE (never deleted).
`school_profiles.id_card_design`: classic | bold | landscape (Figma A05.6 options A–C).

### platform_owners, platform_sessions, platform_tokens, platform_audit, schools.status (Platform Console)

**Central platform tables** (no school_id): RLS on with no policy and no grant to
`edupilot_app`; used only by `src/features/platform/` on the owner connection.
`platform_owners`: the people who run the platform (name, email, argon2id hash, failed
attempts, locked until); made only by `npm run console:owner`. `platform_sessions`: their
signed-in devices (token hash, 12 hours). `platform_tokens`: one-time "choose your password"
links (hash, 24 hours, used at). `platform_audit`: every owner action (owner, action, summary,
school and its name at the time, old and new value), append-only.
`schools.status`: `onboarding` (added in the console, until the first invitation is accepted),
`active` (default, every older school), `grace` (S19: needs `grace_ends_on`; sign-in works, banner),
`suspended` (no sign-in or links; an open session keeps only the gate). Checked by constraints.
`schools.status_reason`: the reason for the last change. Design: `docs/PLATFORM-CONSOLE.md`.

S19 adds: `platform_owners.role` (`owner` · `support`), `totp_secret` (encrypted), `totp_enabled_at`,
`totp_last_step`, `recovery_code_hashes`; `platform_sessions.verified_at` (null until the second
step); `platform_licences` (central, one per school: kind, start, year one end, licence and
maintenance fee in naira, paid on, pupils expected); `schools.feature_*` (seven booleans, Figma
P01.8; payroll off by default); and the tenant table `onboarding_files` (the pupil file checked
in Add school, as CSV; RLS policy, SELECT only for `edupilot_app`, written by the console).

S24 adds (central, RLS on, no grant): `platform_licences.renews_on` (next renewal; starts at the end
of year one) and `renewal_reminder_for` (the renewal date the 60-day reminder went for);
`platform_licence_invoices` (number `LIC-YYYY-NNNN` unique, school, period, amount, sent to,
sent at, paid on); `platform_backup_runs` (kind hourly · nightly · drill, ok, detail, finished at);
`platform_releases` (version unique, notes, status staged · live · previous, at most one live,
steps ticked, went live at); `platform_hosting_bills` (provider, amount, due on, paid on);
`platform_settings` (one row: alert emails and three switches, card label and expiry month,
invoice bank details); `platform_alerts` (kind + key unique: each alert is sent once).
Tenant tables: `support_grants` (requested by a console account, reason, scope pupils ·
attendance · fees, hours 1–72, status requested · granted · declined · cancelled, decided by,
ends at, ended at and by; SELECT and UPDATE for `edupilot_app`: the Administrator decides) and
`support_views` (grant, who, page, when; SELECT only). Both written by the console.

S25 adds (central, RLS on, no grant): `platform_exports` (school, scope full · pupils · results,
status preparing · ready · failed, is_final for an erasure's export, requested by, ready at,
expires at (7 days), file name, the workbook (bytea), size, rows, error, downloaded at; deleted
with the school) and `platform_erasures` (school (null once erased) and its name, who signed the
letter and its date, the letter (removed at erasure), recorded by, hold ends on (14 days), the
final export, status hold · cancelled · erased, cancelled by and why, final export ready and
downloaded at, erased at and by, certificate `ERA-YYYY-NNNN`, backups clear on, rows deleted; one
open request per school). `platform_audit` is read-only: a trigger refuses UPDATE and DELETE
except an erasure's removal of the erased school's entries; its link to `schools` is now
"no action", so a school can only be deleted by an erasure.

## Seeding groups and permissions

`drizzle/0003_s1_rls.sql` defines `edupilot_seed_school(school_id, reset_permissions)`. A
trigger on `schools` runs it for every new school, so each school starts with the 11 standard
groups and the default permissions. "Reset to default" on the Permissions page runs it again
with `reset_permissions = true`. The defaults are listed in `docs/sprints/S1/data-and-api.md`.

S2 (`drizzle/0005_s2_rls.sql`) redefines the function: it also gives `school.manage` to
Administrator and Director, creates the `school_profiles` row, and adds the default grade
bands and rubric levels when a school has none (`docs/sprints/S2/data-and-api.md`).

S3 (`drizzle/0008_s3_rls.sql`) redefines it again to give `staff.manage` to Administrator,
Director and Administration.

S4 (`drizzle/0010_s4_rls.sql`) redefines it again: `admissions.view` for Director,
Administrator, Administration and Registrar; `admissions.manage` for Administrator,
Administration and Registrar.

S5 (`drizzle/0012_s5_rls.sql`) redefines it again: `calendar.staff` for every staff group,
`calendar.manage` for Administrator, Administration and Director, `calendar.approve` for
Director and Administrator.

S6 to S8 add their permissions the same way (see each sprint's data-and-api.md). S9
(`drizzle/0020_s9_rls.sql`) adds `fees.items`, `fees.override` and `payments.record` for
Administration, Accountant and Director. S10 (`drizzle/0023_s10_rls.sql`) adds `notices.send` (Administration,
Director) and `messages.view` (Administrator, Director, Administration).

The app role may update `schools.name` only (column grant), and only its own row
(`schools_update_current_school` policy).

## Database roles

| Role | Login | Used for |
|---|---|---|
| connecting user (`postgres` on Supabase) | yes | migrations, health check, test setup; owns the tables |
| `edupilot_app` | no | switched to inside `withSchool()`; row-level security applies to it |

`edupilot_app` grants:

| Table | Grants | Why not more |
|---|---|---|
| schools | SELECT | schools are created by operators, not the app |
| school_notes | SELECT, INSERT, UPDATE, DELETE | example table |
| users, groups | SELECT, INSERT, UPDATE | people and groups are turned off, never deleted |
| user_groups, group_permissions | SELECT, INSERT, DELETE | membership and ticks are added or removed |
| sessions | SELECT, UPDATE | created by the sign-in path (owner connection, see ARCHITECTURE) |
| account_links | SELECT, INSERT, UPDATE | the Administrator makes and cancels invitations; the public pages use the owner connection |
| user_passwords | none | password hashes are never readable by the app's role |
| audit_log | SELECT, INSERT | **append-only**: the app can never change or delete history |

Plus `USAGE` on schema `public` and `EXECUTE` on `edupilot_seed_school`.

S26: `sessions.handover_hash` (unique; the hash of a one-time 2-minute code that moves a sign-in
from the shared address to the school's own; null otherwise) and `platform_old_addresses`
(central, RLS on, no grant: slug (primary key), school, changed at, forwards until (90 days);
deleted with the school).
