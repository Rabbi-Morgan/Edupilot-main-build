# S17 — acceptance steps

Plan's acceptance: all seven quality targets measured and recorded; backup restored into a
clean database; pilot checklist signed.

1. **All automated checks.** `npm run check`
   - `s17-hardening` covers:
     - reading the template rows;
     - check without saving;
     - import, duplicates, undo and double undo;
     - past results and their average;
     - permissions and tenant isolation;
     - rate-limit counting and reset;
     - error recording and job runs.
   - `migrations` checks RLS on the new tables and that the central operations tables have no
     grant.
   - Vitest is blocked on this computer by Windows Application Control; GitHub CI runs it.

2. **Quality targets.** Actions → Load test → Run workflow: five notices with the numbers. The
   seven targets are recorded in `docs/operations/quality-targets.md`. **Done**, with the
   owner's phone checks marked there.

3. **Restore into a clean database.** Set `BACKUP_PASSPHRASE` (16+ characters) and run
   `npm run backup:drill`. It prints "Restore drill passed". **Done** on the dev database and in
   CI (`docs/operations/restore-drills.md`).

4. **Past results.**
   - Sign in as an Administrator. Data Centre → Import past results → Download template.
   - Fill in a few rows for real admission numbers, plus one wrong row → Check rows: the
     wrong row is listed.
   - Import → open the pupil: Past results shows the session and term with its average.
   - Import history → Undo: the results are gone.

5. **Monitoring.** Open `/health/check`: `{"ok":true,…}`. Set `ALERT_EMAIL`; server errors
   appear in `/dev/mail` (development) at most once per kind every 30 minutes.

6. **Rate limit.** Request a sign-in email for the same address six times in an hour, at most
   three in any 10 minutes (the S1 cap): from the sixth, no email is sent, and the page looks the same.

7. **Pilot checklist.** Work through `docs/operations/go-live.md` and sign §6. **Owner and
   Wakefield's Director.**
