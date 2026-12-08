# S3 — where to edit

| I want to change… | Edit this | Notes |
|---|---|---|
| Pupil fields and their rules | `src/features/pupils/pupils.ts` → `PupilInput`, `cleanPupil` | Form: `src/features/pupils/ui/PupilForm.tsx` |
| School ID format | `src/features/pupils/school-id.ts` | `schoolIdPrefix` (WIS), `admissionNumberIssuer` (year + 4 digits, the lock) |
| What makes a pupil "New" | `src/features/pupils/pupils.ts` → `listPupils` / `getPupil` (admitted on or after the open term's start) | Not stored |
| Pupil list: page size, search, filters | `src/features/pupils/pupils.ts` → `PAGE_SIZE`, `listPupils`; page `src/app/(app)/pupils/page.tsx` | |
| Pupil profile layout | `src/app/(app)/pupils/[id]/page.tsx` | Guardians modal `ui/GuardianEditor.tsx`, subjects `ui/PupilSubjects.tsx`, withdraw `ui/PupilStatusButton.tsx` |
| Family rules (who is one family, primary contact) | `src/features/pupils/families.ts` | A family = the primary guardian's phone |
| What the QR codes hold | `src/features/pupils/families.ts` → `familyQrPayload` (`FAMILY:<token>`); pupil QR = School ID | Drawn by `qrSvg` (the `qrcode` library) |
| Phone number rules and display | `src/lib/phone.ts` | +234 803… is stored as 0803… |
| Accepted date formats | `src/lib/dates.ts` → `parseDate` | 2017-03-14 or 14/03/2017 |
| Photo size and crop | `src/features/pupils/ui/PhotoPicker.tsx` (browser: 400×400 JPEG) and `PHOTO_MAX_BYTES` in `pupils.ts` (server limit) | Served by `src/app/(app)/pupils/[id]/photo/route.ts` |
| Import columns, template, problem wording | `src/features/pupils/import.ts` → `IMPORT_COLUMNS`, `importTemplateCsv`, `checkRows` | Screen: `ui/ImportPupils.tsx`; max rows `MAX_IMPORT_ROWS` |
| CSV reading/writing | `src/lib/csv.ts` | |
| Staff categories and statuses | `src/features/staff/categories.ts` | |
| Staff rules | `src/features/staff/service.ts` | Form `src/features/staff/ui/StaffForm.tsx`; pages `src/app/(app)/staff/` |
| Teacher assignment rules | `src/features/staff/assignments.ts` | Screen `src/features/staff/ui/AssignmentsBoard.tsx`, page `src/app/(app)/setup/assignments/page.tsx` |
| Who may do what | Pages: `requirePermission(...)`; services: `assertCan(...)` | pupils.view / pupils.edit (pupils, guardians, import), staff.manage (staff), school.manage (assignments) |
| Default groups for "Manage staff records" | `edupilot_seed_school` in a **new** migration (copy `drizzle/0008_s3_rls.sql`) | Existing schools: the Permissions matrix |
| Menu links | `src/app/(app)/layout.tsx` | Setup tabs: `src/features/setup/ui/SetupHeader.tsx` → `TABS` |
| Shared look of pupil and staff pages | `src/features/pupils/ui/people.module.css` | |
| Page title bar (title, subtitle, buttons) | `src/components/PageHeader/` | Link styled as a button: `src/components/Button/ButtonLink.tsx` |
