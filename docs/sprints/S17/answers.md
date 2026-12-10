# S17 Hardening, data load and pilot: owner's answers (asked 2026-12-10)

- **Backups:** a `pg_dump` script run daily by a scheduled GitHub Actions job; the dump is kept
  as a private, encrypted workflow artifact for 30 days. A restore script, tested into a clean
  database. Works with any Postgres host; nothing to pay for.
- **Wakefield history:** a results-history CSV import (each Excel sheet saved as CSV, like the
  pupils import) with a template defined by Edupilot. The owner tests it with the real files
  later. No spreadsheet library.
- **Monitoring:** no new services. Server errors are recorded in a table and emailed to the
  owner (rate-limited); `/health` is extended so a free uptime checker the owner sets up can
  ping it. No new library.
- **Hosting for the pilot:** Vercel + Supabase. The go-live checklist and cron setup are
  written for it; no accounts are created by Claude.
