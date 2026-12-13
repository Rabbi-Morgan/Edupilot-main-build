# S25 — Console: platform audit and data export and erasure: summary

Goal (plan): the Owner can prove what happened and honour data requests.

The owner's answers (2026-12-13): exports as an Excel workbook (one sheet per table, exceljs, no
new library); erasure step 1 is the Director's signed letter, uploaded by the Owner; a 14-day hold;
the certificate states when older backups expire (30 days after the erasure).

Built:
- Platform audit (P05): `/console/audit` with filters, 30 days on screen, Export log (CSV, whole
  log); school Administrators' support decisions shown alongside; failed sign-ins now recorded.
  A database trigger makes `platform_audit` read-only for everyone.
- Owner security: console accounts, two-step state, recovery codes left, devices, last sign-in.
- Exports (P06): New export (Full, Pupils and guardians, Results), made by the tick, kept 7 days,
  each download recorded. Secrets and files are left out.
- Erasure (P06, P06.m): record the written request (letter), final export at once, 14-day hold
  with Cancel request, Erase and certify (type the school's name), certificate `ERA-YYYY-NNNN`.
  The erasure checks that no row with the school's id is left in any table.
- The development message tick now also runs the platform jobs (S24 reminders, S25 exports).

Data: see DATA-MODEL (S25). Migrations 0054 (tables), 0055 (RLS, checks, one open erasure per
school, the read-only trigger, platform_audit → schools "no action").

Gaps: DESIGN-GAPS #191–#194. Backlog: Director's request in the app, exports with files, Owner
security actions.
