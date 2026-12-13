# Edupilot — instructions for Claude Code

**At the start of every session, read this file and `docs/ARCHITECTURE.md`.**
Then read the docs for the sprint you are working on (`Edupilot-Sprint-Plan.md`, `docs/sprints/`).

Edupilot is a multi-school school management system. Wakefield International School is the
first school. The owner is a frontend engineer and sole maintainer: optimise for code they can
read and edit. Clarity over cleverness.

## Rules for the whole build (from section 2 of Edupilot-Sprint-Plan.md)

- Every table carries `school_id`. Every query filters by it, enforced in one data-access layer
  (`src/db/tenant.ts`, `withSchool()`) plus Postgres row-level security.
- Permissions are checked on the server, never only in the UI.
- Each school's name, logo, colours and report layouts come from settings, never hard-coded.
  Wakefield is the first row, not special code.
- Every approval, payment confirmation, score edit and attendance correction writes an audit
  record (who, when, old value, new value).
- Every notification type has an on/off switch per school.
- Plain, small modules. One feature per folder. Comments explain why, not what. No clever
  abstractions: the owner must be able to edit it.
- The Figma file "Edupilot | Product Design System" (key `Kdf1Qr842Z4olLfFuE6pT0`, v2 board) is
  the source of truth for every screen and component, read through the Figma MCP tools.
  Missing screens are logged in `docs/DESIGN-GAPS.md`, never invented. Design tokens come from
  the Figma v2 board: Plus Jakarta Sans headings, Inter UI, JetBrains Mono references, school
  theme colour as a variable.
- No new library without a one-line justification in `docs/DECISIONS.md`.

## Working rules

- Build only the current sprint. Out-of-scope ideas go in `docs/BACKLOG.md` as one line.
- Every new tenant table needs: a `school_id` column, an RLS policy in a migration (copy the
  `school_notes` policy in `drizzle/0001_tenant_rls.sql`), grants to `edupilot_app`, and a
  tenant-isolation test.
- Never query a tenant table with `getDb()` directly. Use `withSchool(schoolId, tx => ...)`.
  The only exceptions are the sign-in lookups in `src/features/auth/sign-in.ts`,
  `account-links.ts` (invitation and reset pages), `my-password.ts` and `sessions.ts`, and the public application form's school lookup in
  `src/features/admissions/public.ts`, and the list of schools in the message tick
  (`src/features/notices/tick.ts`), and the result link lookup by token
  (`src/features/result-links/viewer.ts`), and the school found from a request's address and "Find your school"
  (`src/features/school-address/server.ts`, `find.ts`; S26), and the sign-in hand-over (`src/features/auth/handover.ts`), and the Platform Console (`src/features/platform/`: school
  list, counts and status only; S25 erasure deletes a school there), all marked "CROSS-SCHOOL ACCESS".
- `platform_audit` is read-only (a database trigger). Never update or delete it; only
  `src/features/platform/erasure.ts` may remove an erased school's entries.
- S17 operations tables (`rate_limit_hits`, `app_errors`, `job_runs`, `src/features/operations/`) are
  central, read on the owner connection, marked "CENTRAL OPERATIONS DATA"; never put school data in them.
- Edupilot Practice (`src/features/practice/`, S15) is central, not tenant, data: its `practice_*`
  tables have no school_id and are read on the owner connection, marked "CENTRAL PRACTICE DATA".
  The school app's role has no grant on them. Never read a school's tables from there except
  through `withSchool` (the parent's own child) or the marked school list.
  S16: a linked pupil's finished mock is copied into the school's `mock_results` tenant table
  inside `withSchool` (`src/features/practice/sync.ts`); the school app reads only that copy.
- Platform Console (`/console`, `src/features/platform/`) has its own owner accounts, sessions and cookie
  (`platform_*` tables, no school_id, no grant for the school app's role). Every console page and action starts
  with `requireOwner()`; every owner action calls `recordPlatformAudit(tx, ...)` in the same transaction.
  Design: `docs/PLATFORM-CONSOLE.md`.
- Every server action gets the person with `requireActor()` and calls a service function that
  starts with `assertCan(actor, "<permission>")`. Pages use `requirePermission()`.
- Every change that must be audited calls `recordAudit(tx, ...)` inside the same `withSchool`
  transaction as the change.
- Components use the CSS variables in `src/styles/tokens.css`; never hard-code colours.
- Do not modify or import `edupilot-landing-v2.html` (separate marketing page).
- Never commit `.env.local`.

## Stack

Next.js 16 (App Router) · TypeScript strict · PostgreSQL (Supabase in dev) · Drizzle ORM ·
postgres-js driver · CSS Modules + CSS variables · Vitest · ESLint · npm · Node 24.
Reasons for each are in `docs/DECISIONS.md`.

## Folder map

```
src/
  app/                    Next.js routes
    (app)/                signed-in pages; layout.tsx checks sign-in and builds the menu; page.tsx is "/", the home dashboard
      access/             /access/users, /users/[id], /groups, /permissions, /audit, /support (S24: grant Edupilot support)
      account/sessions/   /account/sessions — your signed-in devices; account/signature/ — My signature (S22)
      setup/              /setup/profile, /terms, /classes, /assignments, /grading, /notifications, /admissions, /calendar, /attendance
      pupils/             /pupils, /new, /[id], /[id]/edit, /[id]/photo, /guardians, /families, /import (+ bulk photos), /id-cards (S21)
      staff/              /staff, /staff/new, /staff/[id] (+ /photo), /staff/id-cards (S23)
      payroll/            S23: /payroll (pay structure), /staff/[staffId] (pay record), /runs, /runs/[id] (+ /export CSV), /payslips/[lineId]
      admissions/         /admissions (pipeline), /new, /[id], /[id]/edit
      calendar/           /calendar (month), /events, /new, /[id], /approval, /import, /open-days
      attendance/         /attendance (monitor), /absentees (+ /export CSV), /register, /corrections, /new
      results/            /results (score entry list), /entry, /class-comment, /approval, /approval/[armId] (+ /head-comments), /schemes, /schemes/[level]
                          /results/reports (report cards per class), /reports/[armId]
      fees/               /fees (overview, tabs), /items, /items/new, /items/[id], /invoices/[id]
      notices/            /notices (sent notices), /new (broadcast), /log (queue and log)
      parent/             parent portal: /parent (home), /results, /attendance, /fees, /notices, /more, /photo
      results/links/      result links for staff: list, /new, /[id]
      results/practice/   Practice mock results for staff (view only, + /export CSV)
      transport/          /transport (routes), /routes/new, /routes/[id], /vehicles, /crew, /zones, /assignments, /mid-term
      promotion/          /promotion (run), /review/[armId] (class review), /rules, /history
      data/               Data Centre: /data/import (past results, + /template), /data/imports (history, Undo, + /[id]/file)
    practice/             Edupilot Practice (S15, own sign-in and cookie): /practice (learner home), /learn, /sign-in, /sign-up,
                          /forgot, /reset, /enter (parent's one-time link), /image/[id]; /practice/team/* for editors
                          (questions, formats, import, passages, schools, mocks, codes);
                          S16: /practice/mocks, /exam/[id] (timed mock), /results (+ /[id]), /redeem
    console/              Platform Console (own sign-in and cookie): /console/sign-in, /password (one-time link), /two-step;
                          /schools (P01, search), /schools/new (P01.1–P01.5 wizard, + /template), /schools/import (P01.9),
                          /schools/[id] (P01.6, ?tab=), /[id]/status (P01.7), /[id]/features (P01.8), /operations (P04)
                          S24: /licences (P02, + /[schoolId], /invoices, /export), /invoice/[id] (print), /support (P03, + /[grantId]),
                          /operations/backups, /releases, /hosting
                          S25: /audit (P05, + /security, /export), /data (P06 exports, + /exports/[id] download),
                          /data/erasure (+ /[id], /[id]/letter), /certificate/[id] (print)
    school-suspended/     shown to a suspended school's people (Platform Console status)
    find-school/          S26 /find-school — the shared address (app.edu-pilot.net): find a school by name
    handover/             S26 GET /handover — a sign-in from the shared address arrives at the school's address
    gate/                 /gate — phone gate scanner (full screen, outside the menu layout)
    print/report-cards/   A4 report cards to print or save as PDF (outside the menu layout)
    print/receipts/       A4 receipt for a confirmed payment (outside the menu layout)
    print/child-card/     a parent's A4 report card
    print/id-cards/       pupil ID cards on A4 at real size, fronts then mirrored backs (S21); print/staff-cards/ the same for staff (S23)
    print/payslips/, print/bank-schedule/   S23 payslip and bank schedule on A4
    r/[token]/            public result link page (last four digits, then the card)
    jobs/tick/            POST /jobs/tick — the message tick (and S16 mock auto-submit, S24 platform reminders), called by a scheduler with CRON_SECRET
    jobs/backup-report/   POST — the Backup workflow reports each run (S24), with CRON_SECRET
    apply/[slug]/         public online application form (no sign-in), done page, logo
    sign-in/, welcome/    password sign-in (Figma A02 layout); invite/ (set your password), forgot-password/,
                          reset-password/; signed-in Account → Password is (app)/account/password
    no-access/            shown when a page needs a permission you do not have
    school/logo/          GET /school/logo — the signed-in school's logo
    health/               /health — app and database status; /health/check — JSON for an uptime checker (S17)
    dev/components/       /dev/components — component preview (dev only)
    dev/mail/             /dev/mail — emails the app would have sent (dev only)
    layout.tsx, fonts.ts  root layout, font loading, theme attribute
  components/<Name>/      one folder per base component (Name.tsx + Name.module.css);
                          AppShell (sidebar, top bar; sidebar-state.ts: collapse, open modules per person, console accordion), SchoolLogo (logo or initials),
                          ActionForm (small server-action form with error / saved message),
                          PageHeader (page title bar), Button/ButtonLink (link styled as a button)
  features/<feature>/     service.ts (rules + queries), actions.ts (server actions), ui/
    auth/                 passwords: sign-in.ts (identifier + password, lockout), account-links.ts (invitations,
                          resets), password.ts (argon2id, rules), my-password.ts, identifiers.ts; sessions,
                          cookies, getActor/requireActor/requirePermission. Hashes live in user_passwords
                          (no grant for the app role)
    permissions/          permission catalogue, Actor + assertCan, matrix
    users/                users and groups (lists 50 per page); invitations (sendInvitation, inviteAllWaiting queues them and
                          the tick sends INVITE_BATCH per run), account-status.ts, usernames.ts
    audit/                recordAudit(), audit log list
    email/                sendEmail() (dev inbox or Resend)
    setup/                school profile, theme, logo, sessions/terms, classes, subjects,
                          grading, notification switches (one file each)
    pupils/               pupils, School IDs, families + QR, guardians, CSV import, bulk photos (setPupilPhotoByFileName)
    signatures/           S22 My signature: service.ts (save, frozen at approval, images for cards), ui/SignaturePad.tsx
    id-cards/             S23 staff cards: staff-cards.ts, staff-actions.ts. S21 pupil ID cards: rules.ts (designs, PUPIL: QR, status, photo file names), service.ts (design,
                          print log, report lost, gate lookup), actions.ts, ui/IdCard.tsx (three Figma designs)
    staff/                staff records (staff-number.ts: Staff ID), teacher assignments, Add staff with a sign-in (S23)
    payroll/              S23 basic payroll: rules.ts (net pay, months, masked accounts), service.ts (pay records, runs, pay,
                          payslips, bank schedule, CSV), actions.ts, ui/
    admissions/           applications, statuses, admit → pupil, public form (public.ts)
    calendar/             events + approval, CSV/ICS import, open days (open-days.ts, used by S6)
    attendance/           gate.ts (scans: family QR, S21 pupil card QR), register.ts (class register), corrections.ts, overview.ts
                          (monitor, absentees), settings.ts (late / end of day), totals.ts (for reports)
    results/              calc.ts (totals, grades, averages: reuse in S8), schemes.ts, access.ts (who edits which sheet),
                          sheets.ts (score entry), approval.ts (approve / reopen), comments.ts, state.ts (history)
    reports/              card-calc.ts (card numbers), cards.ts (getClassCards), layouts.ts (layout per level,
                          subject groups), access.ts (who sees which class), list.ts, ui/ (one file per layout)
    fees/                 block-rule.ts + block.ts (fee block; resultsHiddenFromParents for S11), ledger.ts +
                          ledger-calc.ts (sums, payment order), items.ts, invoices.ts, payments.ts,
                          adjustments.ts (adjustments, instalments, overrides), receipt.ts, emails.ts, access.ts
    notices/              queue.ts (enqueue, deliverDue, retries), send.ts (email, Termii SMS / WhatsApp),
                          channels.ts + secret.ts (school's provider key, encrypted), recipients.ts,
                          absence.ts, reminders.ts, broadcasts.ts, log.ts, tick.ts + dev-ticker.ts
    portal/               parent portal: children.ts (which children), summary.ts, pages.ts, account.ts
                          (bank reference, receipts, photo, own contact details)
    result-links/         rules.ts (token, digits, WhatsApp), links.ts (staff), viewer.ts (public, CROSS-SCHOOL)
    transport/            rules.ts (seats, licence, mid-term rule), setup.ts (buses, crew, zones, routes, stops),
                          assignments.ts, fees.ts (zone fees, bus lines for issueInvoices), midterm.ts, overview.ts, access.ts
    practice/             Edupilot Practice, central data (no school_id): rules.ts (question rules, marking), math.ts (KaTeX),
                          import.ts (CSV), bank.ts, catalogue.ts (formats, passages), learn.ts (practice mode),
                          accounts.ts + password.ts + session.ts (sign-in), school-link.ts (parent's link),
                          S16 mocks: mock-rules.ts (codes, order, timer, weak topics), mocks.ts (builder), codes.ts
                          (batches, redeem), attempts.ts (sit, timer, finish), results.ts, sync.ts (copy to the school), mock-actions.ts, ui/
    mock-results/         service.ts: a school's copy of Practice mock results (mock_results); who sees which rows, CSV
    promotion/            rules.ts (yearly average, suggestion, undo window), shared.ts (sessions, arms, moves to), settings.ts
                          (rules per level, steps), proposal.ts, review.ts (outcomes, arms, confirm), apply.ts (apply, undo, lock),
                          history.ts, actions.ts
    history/              past results import (S17): rules.ts (template, reading rows), service.ts (check, import, undo,
                          pupil history), actions.ts, ui/ImportHistory.tsx
    operations/           central (S17): rate-limit.ts, client-ip.ts, errors.ts (app_errors + alert email), jobs.ts (job_runs)
    school-address/       S26 per-school web addresses: rules.ts (which site, redirects, addresses; no database),
                          server.ts (the school at this address, old addresses, schoolOrigin for links), find.ts, ui/
    navigation/           menu.ts: the one menu config (modules, icons, pages, who sees them, phone tabs)
    platform/             Platform Console, central: accounts.ts + session.ts (owner sign-in, roles), totp.ts + two-step.ts
                          (authenticator codes), audit.ts (platform_audit), schools.ts (list, Add school, status, feature
                          switches, resend; CROSS-SCHOOL), school-import.ts, onboarding-file.ts, spreadsheet.ts (XLSX/CSV),
                          operations.ts (P04 health from app_errors, job_runs), actions.ts, ui/;
                          S24: licences.ts + licence-rules.ts (renewals, invoices), support.ts + support-rules.ts, alerts.ts,
                          backups.ts, releases.ts, hosting.ts, tick.ts (reminders, backup check, exports), ops-actions.ts;
                          S25: audit-log.ts (P05 list, Owner security), exports.ts + export-rules.ts (workbooks),
                          erasure.ts + erasure-rules.ts (the four steps; the only place a school is deleted)
    support-access/       S24 school side of support access: the Administrator grants, declines, ends, sees views
    school-features/      feature switches per school (S19): rules.ts (what each turns off), read.ts (inside withSchool)
    dashboard/            home dashboards: rules.ts (role, greeting), home.ts (getHome), school-day.ts, waiting.ts,
                          money.ts, teaching.ts (each reuses its feature's service), ui/
  lib/                    names.ts (greetingName), format.ts (formatWhen, formatDay), dates.ts (parseDate), phone.ts,
                          csv.ts (parseCsv, toCsv), input-error.ts (InputError: shown to the person)
  config/env.ts           environment validation (getEnv)
  db/
    schema/               Drizzle table definitions (one file per table)
    client.ts             connection pool (getDb) — not for tenant queries
    tenant.ts             withSchool() — the only way to query tenant tables
    health.ts             database ping for /health
  styles/                 tokens.css (Figma variables, themes), typography.css
  instrumentation.ts      validates env when the server starts
  proxy.ts                S26: sends each request to its address (school, app., console., practice.); off without ROOT_DOMAIN
drizzle/                  SQL migrations (generated + hand-written RLS, group seeding)
scripts/create-admin.mjs  npm run admin:create — first Administrator for a school
scripts/create-practice-editor.mjs  npm run practice:editor — a Practice team editor
scripts/create-console-owner.mjs  npm run console:owner — a Platform Console owner (prints a password link)
scripts/backup/           lib.mjs (encrypt, pg tools), backup.mjs, restore.mjs, restore-drill.mjs (S17)
tests/                    Vitest tests (env, migrations, tenant isolation); tests/load/ the opt-in load tests (6× Wakefield,
                          one school of 12,000 pupils and 5,000 staff, 100 schools at peak)
docs/                     architecture, data model, API, decisions, design map/gaps, sprints;
                          operations/ (go-live, security review, training, restore drills, quality targets)
.github/workflows/        ci.yml (lint, types, tests), backup.yml (hourly + nightly backups, restore drill),
                          load-test.yml (6× load test)
```

## Commands

| What | Command |
|---|---|
| Install | `npm install` |
| Run the app (migrates first) | `npm run dev` → http://localhost:3000/health |
| Run without migrating | `npm run dev:app` |
| All checks (lint, types, tests) | `npm run check` |
| Tests only | `npm test` |
| Type-check | `npm run typecheck` |
| Lint | `npm run lint` |
| Create a migration after editing `src/db/schema` | `npm run db:generate` |
| Create an empty SQL migration (for RLS, grants) | `npx drizzle-kit generate --custom --name=<name>` |
| Apply migrations | `npm run db:migrate` |
| Browse the database | `npm run db:studio` |
| Make a school's first Administrator | `npm run admin:create -- you@example.com "Your Name"` (add a school slug to target another school); prints an invitation link to set a password |
| Make a Platform Console owner | `npm run console:owner -- you@example.com "Your Name"` (prints a link to choose a password; then /console/sign-in and an authenticator app). Add `--support` for a view-only Support account, `--reset-two-step` for a lost phone |
| Make a Practice team editor | `npm run practice:editor -- you@example.com "Your Name"` (prints a link to choose a password) |
| See emails in development | http://localhost:3000/dev/mail (or the terminal); SMS / WhatsApp show there too |
| Stop the dev message tick | `EDUPILOT_DEV_TICK=off` in `.env.local` |
| Backup / restore / restore drill | `npm run backup`, `npm run restore -- <file> <empty db url>`, `npm run backup:drill` (need `BACKUP_PASSPHRASE`) |
| Load test (6×) | `npm run test:load` (runs in the "Load test" workflow) |

Tests create a temporary database (`edupilot_test_xxxx`) on the server in `DATABASE_URL`,
migrate it, and drop it afterwards, so the user in `DATABASE_URL` needs CREATEDB.
