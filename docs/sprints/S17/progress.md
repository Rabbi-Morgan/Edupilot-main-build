# S17 progress (work in progress, not committed)

Done (types and lint clean):
- Tables + migrations 0034 (generated) and 0035 (RLS, grants, `data.import` permission);
  tests/migrations.test.ts updated.
- src/features/operations/: rate-limit.ts (applied to sign-in emails, Practice sign-in, sign-up,
  reset, code redeem, result-link digits), errors.ts (app_errors + ALERT_EMAIL alert),
  jobs.ts; instrumentation.ts onRequestError; /jobs/tick notes job_runs; GET /health/check.
- src/features/history/ (past results import): rules.ts, service.ts, actions.ts,
  ui/ImportHistory.tsx; pages /data/import (+ /template), /data/imports (+ /[id]/file);
  Past results on the pupil record; Data Centre menu.
- scripts/backup/ (lib, backup, restore, restore-drill) + npm scripts; backups/ in .gitignore.

Next:
1. scripts/backup/restore.mjs: the `do $$ ... $$` role statement must use sql.unsafe(...)
   (the tagged template fails with "syntax error at or near $"). Then `npm run backup:drill`
   (set a throwaway BACKUP_PASSPHRASE) until it passes; record the result.
2. .github/workflows/backup.yml: hourly 05–18 UTC Mon–Fri + nightly; install
   postgresql-client-17; secrets BACKUP_DATABASE_URL, BACKUP_PASSPHRASE (owner sets them);
   upload-artifact (7 / 30 days); a drill job on a CI Postgres when scripts change.
3. Tests: s17 (rules of history import, import/undo/duplicates, permission, tenant isolation,
   rate limit, error fingerprint).
4. Load test at 6x (2,100 pupils, 340 staff) as an opt-in Vitest file + workflow; record the
   seven quality targets in docs/sprints/S17/quality-targets.md.
5. Security review write-up; training guide + video script; go-live and rollback checklist
   (Vercel + Supabase).
6. Browser QA, four docs, merge docs (DECISIONS: hourly backups for the 1-hour target),
   DESIGN-GAPS from #150, commit, CI, tag sprint-s17-done.
