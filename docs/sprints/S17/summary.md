# S17 — Hardening, data load and pilot (summary)

Goal: safe to run at Wakefield. Owner's answers: `answers.md`.

## What was built

1. **Past results import** (the optional Wakefield history, Data Centre in the menu):
   - an Edupilot CSV template, one row per pupil, session, term and subject;
   - check rows first (nothing saved), with problem rows and a "rows to fix" CSV, and
     duplicates of earlier imports skipped;
   - import, and Undo of a whole file from Import history (audited);
   - "Past results" on the pupil record, per session and term with an average.
   Kept apart from live results (`history_results`), so old sessions never change report
   cards or promotion. Permission `data.import` (Administrator, Administration).
2. **Load test at 6×** (`tests/load/load-6x.test.ts`, "Load test" workflow): six schools of
   350 pupils at once: gate scans, every report card, 500 parents opening result links, main
   pages, promotion. All targets met (`docs/operations/quality-targets.md`).
3. **Security review** (`docs/operations/security-review.md`):
   - checked every action, route and service for a permission check;
   - rate limits on sign-in emails, Practice sign-in, sign-up and reset, code redeem and
     result-link digits (`rate_limit_hits`, hashed keys);
   - security headers on every response (no referrer, no framing, HSTS).
4. **Backups**:
   - `npm run backup` (pg_dump, encrypted AES-256-GCM), `npm run restore` (into an empty
     database, then checks every table's row count) and `npm run backup:drill`;
   - the "Backup" workflow runs hourly in school hours plus nightly. Hourly, not daily,
     because the brief's target is "no loss beyond 1 hour";
   - the drill passed on the dev database and in CI (`docs/operations/restore-drills.md`).
5. **Monitoring**:
   - server errors are saved in `app_errors` and emailed to `ALERT_EMAIL`, at most once per
     kind of error every 30 minutes;
   - the tick records its last run;
   - `GET /health/check` returns JSON for a free uptime checker. It answers 503 if the
     database is down or the tick has stopped.
6. **Training guide, video script, go-live and rollback checklist** in `docs/operations/`
   (written for Vercel + Supabase).

## Not built (BACKLOG / DESIGN-GAPS #150–#154)
- Column matching (A18.4).
- Data Centre overview, export and fee import (A18.1, A18.8, A18.7).
- `.xlsx` files.
- Past results on report cards and in the parent portal.
- Offline gate queue.
- Platform owner account.

## Still for the owner
- Set GitHub secrets `BACKUP_DATABASE_URL` and `BACKUP_PASSPHRASE`, then run the first
  production restore drill.
- Set up the uptime checker and `ALERT_EMAIL`.
- Time pages and the gate on real phones.
- Test the import with Wakefield's real spreadsheets.
- Settle the data protection items.
- Sign the pilot checklist (`docs/operations/go-live.md` §6).
