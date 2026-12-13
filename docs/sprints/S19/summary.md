# S19 — Platform Console core: Schools module

Goal (plan): the Owner can create and manage schools without touching the database. Built on the
Platform Console's first slice (branch platform-console). Design: `docs/PLATFORM-CONSOLE.md`.

Owner's answers (2026-12-13):

- Add school step 4: check the file now, import it later (Pupils → Import).
- XLSX: add exceljs.
- Owner two-step sign-in: authenticator app.
- Suspended school: a gate phone already signed in keeps recording scans.

## Built

| Plan deliverable | Where |
|---|---|
| Console at its own address, Owner and Support roles, Owner two-step sign-in, platform tables | `/console`, `platform_owners.role`, `two-step.ts`, `/console/two-step` |
| All schools list with status filter and search | `/console/schools?status=&q=` |
| Add school wizard, nothing written until Create school, one transaction | `/console/schools/new`, `addSchool` |
| School detail with counts only | `/console/schools/[id]` (tabs) |
| Change status (Active, Grace period, Suspended), reason, Administrator emailed | `/console/schools/[id]/status`, `setSchoolStatus` |
| Feature switches read by the school app | `/console/schools/[id]/features`, `school-features/` |
| Import schools from XLSX with row-by-row check | `/console/schools/import` |
| Wakefield back-filled as Active | `schools.status` default `active` (migration 0040) |
| Every action audited; Support view only on the server | `recordPlatformAudit`, `assertOwnerRole` |

Migrations: `0042_s19_console_core`, `0043_s19_console_rls`, `0044_s19_pupils_expected`. All
additive; existing schools stay Active with every switch on except Payroll (no module yet).
Rollback: drop `platform_licences` and `onboarding_files`, the new columns, and put back the
three-value status check from 0041 (no existing data uses the new values until the owner sets them).

## Not built (DESIGN-GAPS #169–#174, BACKLOG)

- Licence invoice, paid date and reminders (S24, P02); Request support access (S24, P03).
- Payroll and ID card modules: their switches are stored for S23 and S21.
- Grace period does not end by itself; suspended schools' messages and public pages keep going.
