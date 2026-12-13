# S25 — acceptance steps

Plan's acceptance: an erased school's data is gone from the database and the next backup cycle;
the audit keeps the fact of erasure only.

1. **Automated checks.** `npm run check`. `tests/s25-audit-erasure.test.ts` covers the rules, the
   read-only audit (update and delete refused on the owner connection), failed sign-ins, the export
   workbook (tables present, secrets and files absent, other schools absent, downloads recorded,
   7-day expiry), the full erasure (locked before the final export and the hold, wrong name refused,
   Support refused, then no row with the school's id in any table, the audit keeping only
   `erasure.completed`, the other school untouched) and cancelling.

2. **Audit.** Console → Platform audit. Sign in with a wrong code once: a Blocked row. Export log.

3. **Export.** Data and erasure → New export (a test school, Full). After the next tick, Download:
   the workbook opens in Excel with a sheet per table.

4. **Erasure (on a test school only).** Erasure requests → record a request with a PDF letter. The
   final export appears under Exports. Open the request: steps 1–2 Done, 3 In progress, 4 Locked.
   In a test database, move `hold_ends_on` to today; Erase and certify with the school's name.
   The certificate opens; the school is gone from Schools; Platform audit shows only "Erased …".

5. **Next backup.** Run the Backup workflow; restore the file into an empty database
   (`npm run restore`) and check: `select count(*) from schools where name = '<erased school>'` is 0.
