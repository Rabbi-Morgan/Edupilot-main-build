# S3 — data and API

## Tables added

All tenant-scoped (`school_id`), with row-level security (copy of the `school_notes` policy),
select/insert/update/delete granted to `edupilot_app`, and a tenant-isolation test
(`tests/s3-tenant-isolation.test.ts`). Created in `drizzle/0007_s3_people.sql`; grants,
policies and the seed function in `drizzle/0008_s3_rls.sql`. Full column lists: `docs/DATA-MODEL.md`.

| Table | Notes |
|---|---|
| families | name ("Okafor family"), `qr_token` (unique, random) |
| guardians | family_id, full_name, relationship, phone (digits, 0803…), email, is_primary |
| pupils | admission_number (unique per school), names, date_of_birth, gender, class_arm_id, admission_date, home_address, status (active / withdrawn), family_id, photo (`bytea`) |
| pupil_subjects | (pupil_id, subject_id) — the subjects a pupil takes |
| staff | full_name, category, position, phone, email, status (active / on_leave / left), user_id (optional, unique) |
| arm_class_teachers | class_arm_id (key) → staff_id: one class teacher per arm |
| subject_teachers | staff_id, subject_id, class_arm_id; unique (subject_id, class_arm_id): one teacher per subject per arm |

## Permission

| Key | Matrix label | Default groups |
|---|---|---|
| staff.manage | Manage staff records | Administrator, Director / Head of School, Administration |

Pupils use the S1 rows `pupils.view` and `pupils.edit`; teacher assignments use `school.manage`.

## Pages and routes

| Route | Permission | Figma |
|---|---|---|
| `/pupils` | pupils.view | A05.1, A05.m1 |
| `/pupils/new` | pupils.edit | A05.4 |
| `/pupils/[id]` | pupils.view | A05.2, A05.m2 |
| `/pupils/[id]/edit` | pupils.edit | A05.4 |
| `/pupils/guardians` | pupils.view | none (gap) |
| `/pupils/families` | pupils.view | none (gap) |
| `/pupils/import` | pupils.edit | A05.3, A05.m3 |
| `GET /pupils/import/template` | pupils.edit | CSV template download |
| `GET /pupils/[id]/photo` | pupils.view | the pupil's photo |
| `/staff`, `/staff/new`, `/staff/[id]` | staff.manage | A19.1 (form A19.2 without pay) |
| `/setup/assignments` | school.manage | A03.4, A03.m4 |

## Server actions

| Action | Service | Audit action |
|---|---|---|
| createPupilAction | `createPupil` | pupil.created |
| updatePupilAction | `updatePupil`, `setPupilPhoto` | pupil.updated, pupil.photo_changed / pupil.photo_removed |
| setPupilStatusAction | `setPupilStatus` | pupil.withdrawn / pupil.reinstated |
| savePupilSubjectsAction | `setPupilSubjects` | pupil.subjects_changed |
| saveGuardianAction | `addGuardian` / `updateGuardian` | guardian.added / guardian.updated |
| removeGuardianAction | `removeGuardian` | guardian.removed |
| checkImportAction | `checkImport` | none (nothing saved) |
| runImportAction | `runImport` | pupils.imported (counts) |
| saveStaffAction | `createStaff` / `updateStaff` | staff.created / staff.updated |
| saveClassTeacherAction | `setClassTeacherArms` | assignment.class_teacher |
| assignSubjectAction | `assignSubject` | assignment.subject |
| removeAssignmentAction | `removeSubjectAssignment` | assignment.subject_removed |

## For later sprints

- `familyQrPayload(token)` / pupil School ID — S6 gate scanner reads these.
- `pupilCountsByArm(schoolId)`, `classTeacherNames(schoolId)` — class lists (S5, S7).
- `subject_teachers` — S7 opens score entry only for the assigned teacher.
- `giveLevelSubjects` — S4 admit step puts a new pupil on their level's subjects (via `createPupil`).
