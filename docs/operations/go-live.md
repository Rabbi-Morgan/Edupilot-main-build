# Go-live and rollback checklist (Vercel + Supabase)

For the Wakefield pilot (owner's choice, S17). Tick every line; the pilot starts only when all
of section 1–4 are ticked and section 6 is signed. Nothing here is done by Claude: accounts,
passwords and payments stay with the owner.

## 1. Accounts and data protection
- [ ] GitHub repository is private; owner's GitHub, Vercel and Supabase accounts use two-factor sign-in.
- [ ] Hosting card works for dollar charges (test a small charge); billing alerts to the owner and a second person (brief 20.3).
- [ ] Data processing agreement with Wakefield signed; NDPC registration and hosting region settled with a lawyer (brief 20.3).
- [ ] Wakefield's Director has recorded the decision on showing authorised collectors at scan-out (brief: open).

## 2. Database (Supabase)
- [ ] A production project (Pro plan recommended for its own daily backups, in addition to ours), region chosen.
- [ ] Session pooler URL (port 5432) copied; the user can `SET ROLE edupilot_app` (default `postgres` user can).
- [ ] From your computer, with `DATABASE_URL` set to production: `npm run db:migrate`.
- [ ] `npm run admin:create -- <director's email> "<name>"` for Wakefield's first Administrator. It prints a one-time link (30 days): give it to that person privately; they choose a password.

## 3. App (Vercel)
- [ ] Import the GitHub repository in Vercel; framework Next.js; Node 24.
- [ ] Environment variables (Production): `DATABASE_URL`, `APP_URL` (e.g. https://app.edupilot.ng),
      `EMAIL_FROM`, `RESEND_API_KEY`, `CRON_SECRET`, `SECRETS_KEY`, `ALERT_EMAIL`.
      Make `CRON_SECRET` and `SECRETS_KEY` with the commands in `.env.example`; keep copies in a password manager.
- [ ] Domain added; HTTPS works; Resend domain verified (invitation and reset emails arrive, not in spam).
- [ ] S26 per-school addresses: `docs/operations/school-addresses.md` (wildcard `*.edu-pilot.net`, `ROOT_DOMAIN`).
- [ ] Scheduler: every 5 minutes, `GET https://<domain>/jobs/tick` with header
      `Authorization: Bearer <CRON_SECRET>`. Vercel Cron on Hobby runs only once a day, so use
      Vercel Pro cron, or a free external cron service (e.g. cron-job.org) that can send the header.
- [ ] `https://<domain>/health` shows Running and Connected.

## 4. Safety nets
- [ ] GitHub → Settings → Secrets → Actions: `BACKUP_DATABASE_URL` (production pooler URL) and
      `BACKUP_PASSPHRASE` (16+ characters, in the password manager). Actions → Backup → Run workflow:
      the run passes and an `edupilot-backup-…` artifact appears.
- [ ] Restore drill against production: `npm run backup:drill` with `BACKUP_DATABASE_URL` set;
      write the result in `restore-drills.md`. Repeat every term.
- [ ] Uptime checker (e.g. UptimeRobot, free): HTTP check of `https://<domain>/health/check`
      every 5 minutes, alert by email and SMS to the owner. 200 = fine, 503 = database or
      scheduler problem.
- [ ] Error alerts: trigger one by hand (e.g. open `/pupils/not-a-real-id` is a 404, not an error;
      instead check `app_errors` after the first week) and confirm `ALERT_EMAIL` receives mail.
- [ ] Load test passed on the release you deploy (Actions → Load test); numbers in `quality-targets.md`.

## 5. Wakefield's data and people
- [ ] School setup: profile, logo, theme, session and terms, classes and arms, subjects, grading,
      notification switches, attendance times.
- [ ] Pupils imported (Pupils → Import), guardians checked, family QR cards printed.
- [ ] Staff added on Access → Users (groups checked); "Make parent accounts for guardians", then "Invite everyone waiting". Follow up anyone still "Invited" or "Invitation expired".
- [ ] Past results imported (Data Centre → Import past results), one session per file; spot-check
      five pupils' Past results against the old sheets.
- [ ] Staff training done (`training-guide.md`); gate phone set up and tested on the real phone.
- [ ] Fee items and the first term's invoices checked with the bursar (no opening balances: brief).

## 6. Pilot sign-off
| | Name | Date | Signature |
|---|---|---|---|
| Owner (Edupilot) | | | |
| Wakefield Director | | | |

## Rollback

Edupilot keeps every change in git and every release in Vercel, so a bad release is undone in
minutes. Decide within the first hour of a problem.

1. **Bad release, data fine** (pages break after a deploy): Vercel → Deployments → the last good
   one → "Promote to Production" (instant). Then fix and redeploy. Database migrations only add
   tables and columns, so the older release keeps working with the newer database.
2. **Bad data** (a wrong import, a mistaken bulk action): first use the feature's own undo
   (import Undo, promotion Undo, payment reversal, attendance correction). These are audited.
3. **Database lost or damaged**: create a new empty Supabase database (or project), then
   `npm run restore -- <latest backup file> <new database URL>` (download the artifact from
   Actions → Backup; the restore checks every table's row count), then change `DATABASE_URL`
   in Vercel and redeploy. At most one hour of school-day changes is lost (hourly backups).
   If Supabase's own point-in-time restore is available (Pro plan), prefer it: it loses less.
4. **Go back to the old way for a day**: gate staff use the class register on paper; teachers
   enter it later through Attendance → Corrections (audited). Fees and results wait.
5. Tell the Director what happened and what was lost, in writing, the same day.
