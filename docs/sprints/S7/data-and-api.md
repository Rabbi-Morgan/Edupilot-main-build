# S7 — data and API

## Tables added

Every table is tenant-scoped (`school_id`) with row-level security (a copy of the
`school_notes` policy). Each grants select, insert, update and delete to `edupilot_app` and
has tenant-isolation tests (in `tests/s7-results.test.ts`, "tenant isolation"). The tables are
created in `drizzle/0015_s7_results.sql`. Grants, policies, the seed function and
`results.edit_any` are in `drizzle/0016_s7_rls.sql`. Drizzle definitions:
`src/db/schema/results.ts`.

### report_schemes

One row per school and level, once an Administrator saves it. With no row, the defaults in
`schemes.ts` apply.

| Column | Type | Notes |
|---|---|---|
| school_id | uuid | primary key (school_id, level) |
| level | text | primary / junior_secondary / senior_secondary (early years has no scheme) |
| components | jsonb | `[{key, name, max}]`; the maxes add up to 100 |
| bands | jsonb | `[{grade, min, max, remark}]` |
| pass_mark | integer, default 40 | |
| updated_by | uuid FK → users (set null) | |
| updated_at | timestamptz | |

### term_schemes

This is the scheme a term uses. It is copied from the level's scheme the first time a sheet
of that level is saved in the term.

| Column | Type | Notes |
|---|---|---|
| school_id | uuid | |
| term_id | uuid FK → terms (cascade) | primary key (term_id, level) |
| level | text | |
| components, bands, pass_mark | as report_schemes | |

### subject_results

One row per pupil, subject and term.

| Column | Type | Notes |
|---|---|---|
| school_id | uuid | |
| term_id | uuid FK → terms (cascade) | primary key (term_id, pupil_id, subject_id) |
| pupil_id | uuid FK → pupils (cascade) | |
| subject_id | uuid FK → subjects (cascade) | |
| class_arm_id | uuid FK → class_arms (set null) | the pupil's arm when scored |
| marks | jsonb | `{componentKey: number}`, whole or half marks |
| rubric_level | integer | early years only |
| comment | text | subject comment, up to 300 characters |
| updated_by | uuid FK → users (set null) | |
| updated_at | timestamptz | |

Index (school_id, term_id, class_arm_id).

### result_sheets

| Column | Type | Notes |
|---|---|---|
| school_id | uuid | |
| term_id, class_arm_id, subject_id | uuid FKs (cascade) | primary key together |
| status | text | draft / submitted |
| submitted_by | uuid FK → users (set null) | |
| submitted_at | timestamptz | |

With no row, the sheet is "Not started". "Approved" comes from class_approvals.

### class_approvals

| Column | Type | Notes |
|---|---|---|
| school_id | uuid | |
| term_id, class_arm_id | uuid FKs (cascade) | primary key together |
| approved_by | uuid FK → users (set null) | |
| approved_at | timestamptz | |

A row means the class is approved. A reopen, or an edit after approval, deletes it.

### pupil_comments

| Column | Type | Notes |
|---|---|---|
| school_id | uuid | |
| term_id, pupil_id | uuid FKs (cascade) | primary key together |
| class_teacher_comment, head_comment | text | up to 500 characters each |
| updated_by, updated_at | | |

### result_history

| Column | Type | Notes |
|---|---|---|
| id, school_id | uuid | |
| term_id, class_arm_id | uuid FKs (cascade) | |
| action | text | submitted / approved / reopened / edited |
| detail | text | e.g. "Mathematics sent for approval", the reopen reason |
| by_user | uuid FK → users (set null) | |
| created_at | timestamptz | |

This is the approval history on the class page (A07.12). Every step is also in the audit log.

## Permissions

| Key | Matrix label | Default groups |
|---|---|---|
| scores.enter | Enter scores | Class Teacher (own arm: every subject), Subject Teacher (assigned class and subject) |
| results.approve | Approve results | Director, Management; also writes the Head of School comment |
| results.edit_any | Edit any score or comment (new) | Administrator |

Report schemes use `school.manage`.

## Pages and routes

| Route | Permission | Figma |
|---|---|---|
| /results | `scores.enter`, `results.approve` or `results.edit_any` | A07.8 |
| /results/entry?arm=&subject= | the same, plus the sheet check in `access.ts` | A07.1 / A07.m1 |
| /results/class-comment?arm= | edit: class teacher of the arm or `results.edit_any`; view: `results.approve` | A07.11 (without the comment bank) |
| /results/approval | `results.approve` or `results.edit_any` | A07.2 / A07.m2 |
| /results/approval/[armId] | the same | A07.12 / A07.m12 |
| /results/approval/[armId]/head-comments | the same | none (same layout as the class comment) |
| /results/schemes | `school.manage` | A07.4 |
| /results/schemes/[level] | `school.manage` | A07.5, A07.6 |

## Server actions (`src/features/results/actions.ts`)

| Action | Permission | Audit record |
|---|---|---|
| saveSheetAction | `scores.enter` (own sheets, not locked) or `results.edit_any` | `scores.saved` (old and new marks per pupil); `scores.submitted` on submit; `results.approval_cleared` if the class was approved |
| saveCommentsAction | class teacher of the arm / `results.approve` (head) / `results.edit_any` | `class_comments.saved` / `head_comments.saved` |
| approveClassAction | `results.approve` | `results.approved` |
| approveAllAction | `results.approve` | `results.approved` per class |
| reopenClassAction | `results.approve` | `results.reopened` (with the reason) |
| saveSchemeAction | `school.manage` | `scheme.saved` (old and new) |

## For later sprints

- `termScheme(tx, termId, level)` in `schemes.ts`, and `totalOf`, `bandFor` and `averageOf`
  in `calc.ts`, give report cards (S8) the same totals and grades as the score sheet.
- `approvalOf(tx, termId, armId)` in `state.ts`: S8 must print only approved classes, and S11
  must show parents only approved results.
