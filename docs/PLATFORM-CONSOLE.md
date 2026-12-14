# Platform Console: design note

**Status:** confirmed by the owner on 2026-12-13 ("Yes, build it", with the recommended answers:
separate owner accounts, P01 + Add school + P04 first, `schools.status` with suspend, 2-step
sign-in in the next slice). Slice 1 is built. The sprint plan then made the console sprints
S19, S24 and S25; **S19 (Console core) is built** on top of slice 1, see section 4. What is left is
in docs/BACKLOG.md.

The Platform Console is where the platform owner (you) manages every school: add a school,
invite its first Administrator, and watch the service. Figma page 21 "P Platform Console"
(2017:279), frames P01–P06. No sprint covers it; this note proposes the first slice.

Today: schools are added as rows in Drizzle Studio / Supabase, and the first Administrator is
made with `npm run admin:create -- email "Name" school-slug`. The console replaces both.

## 1. Owner accounts are separate from school accounts

Same pattern as Edupilot Practice (`src/features/practice/accounts.ts` + `session.ts`):

- **Own tables, no school_id:** `platform_owners` (name, email, argon2id password hash, failed
  attempts, locked until), `platform_sessions` (token hash, expires, last seen),
  `platform_tokens` (one-time "choose your password" links). Row-level security on, no policy,
  **no grant** to `edupilot_app`: the school app's role cannot read them at all.
- **Own sign-in page and cookie:** `/console/sign-in`, cookie `edupilot_console` with
  `path=/console`, httpOnly, sameSite strict, 12-hour sessions. A school user's cookie is
  never read by the console and an owner cookie is never read by the school app, so a school
  account cannot reach the console even with every permission in its school.
- **Passwords:** argon2id through Node's built-in `crypto.argon2` (the existing
  `src/features/auth/password.ts`), the same password rules, 5 wrong tries → 15-minute lock,
  rate limit on the sign-in action (S17 `rate-limit.ts`). No new library.
- **First owner:** `npm run console:owner -- you@example.com "Your Name"` (copy of
  `scripts/create-practice-editor.mjs`) prints a one-time link (24 hours) to choose a password.
  There is no sign-up page: more owners are added only with the command.
- **2-step sign-in** (Figma shows "Owner · 2-step sign-in on"): proposed as the next slice, not
  this one. It can be built without a library (TOTP is an HMAC over the time, `node:crypto`).
  Until then the console is reachable only with the password, so it goes in BACKLOG as a
  "before a second school goes live" item.

## 2. Cross-school read path

- The console reads `schools` and counts across schools on the **owner connection**
  (`getDb()`), in one folder: `src/features/platform/`. Every such query is marked
  `// CROSS-SCHOOL ACCESS: platform console` and CLAUDE.md's exception list gets that folder.
- **What it may read across schools:** school name, slug, created date, status, number of
  active pupils, number of users. It never reads pupil records, results, fees or messages
  ("School records stay hidden here", P01 subtitle). Looking inside a school is P03 Support
  access, which needs the school's consent and is not in this slice.
- **Writes into a school** (adding its first Administrator) go through `withSchool(newSchoolId)`,
  like any school change, and write the school's own `audit_log` row (actor "Platform Console").
- **Platform audit:** every owner action (signed in, wrong password, locked, school added,
  Administrator invited, status changed) writes a row in a new central table
  `platform_audit` (owner, when, action, school, old value, new value), in the same
  transaction as the change. The app role has no grant on it. P05 (the screen to read it) is
  a later slice; the rows start now.

## 3. First screens

| Order | Frame | Route | Data |
|---|---|---|---|
| 0 | none in Figma (DESIGN-GAPS) | `/console/sign-in`, `/console/password` | The A02 / Q01.1 sign-in layout |
| 1 | P01 Schools · P01.m1 | `/console/schools` | `schools` + pupil counts; status chip |
| 2 | P01.2 Add school (steps 1 and 3 only) | `/console/schools/new` | inserts `schools` (the existing trigger `edupilot_seed_school` gives it its standard groups and default settings); invites the first Administrator: prints the link on screen and emails it (like `admin:create`) |
| 3 | P04 Operations · P04.m | `/console/operations` | existing central `app_errors` (last 7 days, grouped by fingerprint), `job_runs` (message tick, backups), a database ping (`src/db/health.ts`) |

New in the data model for this slice: `schools.status` (`onboarding` · `active` · `suspended`,
default `active` so Wakefield is unchanged). A school added in the console starts as
`onboarding` and becomes `active` when its Administrator accepts the invitation.
**Suspended** stops sign-in for that school (one check in `sign-in.ts`); the switch itself is
a small button on the school's row.

**Not in this slice** (logged in DESIGN-GAPS / BACKLOG, values shown as "—" on P01):
licences, renewals and the licence invoice (P01.2 step 2, P02), support access (P03),
releases / rollback / feature switches (P04 right column, these need a deploy pipeline the
app does not control), platform audit screen (P05), data export and erasure (P06),
Import schools. (The school's web address as a sub-domain came in S26: section 7.)

## 4. S19 Console core (built)

The owner's answers (2026-12-13): pupil file in Add school is checked now and imported later;
XLSX through exceljs; two-step sign-in with an authenticator app; a suspended school's gate phone
stays signed in.

- **Two-step sign-in** (`two-step.ts`, `totp.ts`): the password opens a half-open session
  (`platform_sessions.verified_at` null, 10 minutes) that reaches only `/console/two-step`. The
  first time, the person scans a QR code (secret encrypted with SECRETS_KEY) and gets ten one-time
  recovery codes; after that, a 6-digit code from the app or a recovery code. A code is never
  accepted twice; wrong codes count towards the 5-try lock. Lost phone and codes:
  `npm run console:owner -- email "Name" --reset-two-step`.
- **Owner and Support** (`platform_owners.role`): Support sees every console page; every service
  that changes something starts with `assertOwnerRole(owner)`. Make Support with `--support`.
- **Add school** (P01.1–P01.5, `/console/schools/new`): four steps and Review. Continue checks the
  step on the server; nothing is saved until Create school, which saves in one transaction: the
  school, its licence (`platform_licences`, central), the checked pupil file
  (`onboarding_files`, tenant, read-only for the school), the platform audit, then inside
  `withSchool` the profile (ID prefix, level, town, phone, logo), the Administrator (account,
  group, staff record) and the invitation. The email goes after the commit.
- **School page** (P01.6): counts only (pupils, staff and parent accounts with open invitations,
  last sign-in or gate scan), licence, status, tabs Overview, Licence, Usage, Administrator,
  Activity (this school's platform audit). Resend invitation replaces the old link.
- **Status** (P01.7): Active, Grace period (end date, banner for the Administrator), Suspended.
  Reason required; Administrators emailed. Suspended: nobody can sign in, links stop; a session
  already signed in keeps only "Scan at the gate" (`school-features/rules.ts`), others land on
  `/school-suspended`.
- **Feature switches** (P01.8): columns on `schools` (the school may read its own row). At each
  page `loadActor` removes the permissions of a module that is off (gate, fees, parent portal);
  the fee block, landscape cards and SMS read their switch where they are used. Payroll and ID
  cards are stored for S23 and S21.
- **Import schools** (P01.9): XLSX or CSV, checked row by row, valid rows made exactly like Add
  school (without a licence).

## How to start

1. `npm run db:migrate`
2. `npm run console:owner -- you@example.com "Your Name"` and open the printed link (24 hours).
3. Choose a password, then scan the QR code with an authenticator app and keep the recovery
   codes. You land on `/console/schools`. Sign in again later at `/console/sign-in`.

## 5. S24 Console operations (built)

The owner's answers (2026-12-13): support access as read-only pages in the console; a release log
kept by hand; hosting bills entered by hand with emailed reminders; renewal reminders to the
school's Administrators with a copy to the owner, and an emailed licence invoice.

- **Licences** (P02, `/console/licences`, `licences.ts`, `licence-rules.ts`): tiles, overdue
  banner, chips All / Due in 60 days / Overdue / Onboarding, Export list (CSV). Each school's page
  (`/console/licences/[schoolId]`) has **Send invoice** (the owner types the amount; numbered
  `LIC-2026-0001`; emailed to the Administrators with the bank details from Hosting and alerts;
  printable at `/console/invoice/[id]`) and **Record payment** (paid date; the first payment covers
  start → end of year one, each later one moves `renews_on` on a year). Owner only, platform audit.
- **Renewal reminder**: the regular tick (`/jobs/tick` → `platform/tick.ts`) emails the school's
  Administrators 60 days before `renews_on`, once per date (`renewal_reminder_for`), and sends the
  owner a copy through the alerts.
- **Support access** (P03, `/console/support`, `support.ts`): Owner or Support asks (school, reason,
  scope: pupils list, attendance today or fees list; 1–48 hours); the Administrators are emailed.
  The school's Administrator (`users.manage`) grants, declines or ends it in **Access → Support
  access** (`features/support-access/`, school audit log). While open, `/console/support/[grantId]`
  shows that one read-only list, read inside `withSchool`; every opening is a row in
  `support_views`, which the school sees. It ends by itself at `ends_at`; either side can end it
  early.
- **Operations** (P04): tabs System health, Backups and drills, Releases, Hosting and alerts.
  The Backup workflow posts each run to `POST /jobs/backup-report` (`CRON_SECRET`; repository
  secrets `EDUPILOT_URL` and `CRON_SECRET`). A failed run, or no good backup for 26 hours, emails
  the alert recipients (`ALERT_EMAIL` plus the addresses on Hosting and alerts), once.
  Releases: stage a version, tick the four steps, Release, Roll back: a log only, the deploy is at
  the host. Hosting: bills (reminder 7 days before) and the card's expiry month (30 days before).

## 6. S25 Platform audit and data export and erasure (built)

The owner's answers (2026-12-13): exports as an Excel workbook (exceljs, already in the app); the
Owner uploads the Director's signed letter; a 14-day hold; the certificate states when older
backups expire.

- **Platform audit** (P05, `/console/audit`, `audit-log.ts`): every owner action, sign-in (failed
  ones too) and support session, with the school Administrators' Grant / Decline from
  `support_grants`. Chips All / Sign-ins / Licences / Support access / Exports / Erasure; last 30
  days on screen; Export log (CSV, everything, recorded). A trigger
  (`platform_audit_read_only`, drizzle/0055) refuses every UPDATE and DELETE on `platform_audit`
  for every role, the owner connection included. **Owner security** (`/console/audit/security`):
  each console account's two-step state, recovery codes left, signed-in devices, last sign-in.
- **Exports** (P06, `/console/data`, `exports.ts`, `export-rules.ts`): Full school export, Pupils and
  guardians, or Results. The tick makes one workbook a run: one sheet per school table, read inside
  `withSchool` (the school's own role decides), in pages of 20,000 rows streamed into the file.
  Left out: password hashes, sessions, sign-in links, provider keys, any column named like a
  hash, token or secret, and files (bytea). Kept 7 days; each download recorded.
- **Erasure** (P06, P06.m, `/console/data/erasure`, `erasure.ts`): 1 the Owner records the Director's
  signed letter (PDF, JPG or PNG, up to 2 MB: the server-action limit is 3 MB) · 2 a full final
  export is made at once and kept until the end · 3 a 14-day hold, Cancel request any time ·
  4 Erase and certify: the Owner types the school's name; one transaction removes the school's
  platform audit entries (the trigger's one exception: `SET LOCAL edupilot.audit_erasure = 'on'`),
  deletes the rows that hold "restrict" links (transport assignments, route stops, invoices), then
  the school, which cascades to every school table; it checks that no row with the school's id is
  left anywhere, removes the letter, and writes `erasure.completed` (no school id) and the
  certificate `ERA-YYYY-NNNN` (`/console/certificate/[id]`, printable). Backups made after it hold
  none of the school; the certificate says older backups expire 30 days on.

## 7. S26 Per-school web addresses (built)

The owner's domain is `edu-pilot.net`. With `ROOT_DOMAIN=edu-pilot.net` each school is at
`<slug>.edu-pilot.net`, the console at `console.edu-pilot.net` (paths unchanged: `/console/...`),
Practice at `practice.edu-pilot.net`, and `app.edu-pilot.net` is the shared address ("Find your
school"). The console shows each school's full address (P01, P01.6) and Add school shows the
address being made. **Change web address** (P01.6 Overview, owner only, gap #196): the old address
forwards for 90 days and no other school can take it meanwhile (`platform_old_addresses`); audited
as `school.address_changed`; the Administrators are emailed. Import schools accepts
`lakeview.edu-pilot.net` or any full address in the web address column. Hosting steps:
`docs/operations/school-addresses.md`.
