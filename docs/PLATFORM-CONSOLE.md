# Platform Console: design note

**Status:** confirmed by the owner on 2026-12-13 ("Yes, build it", with the recommended answers:
separate owner accounts, P01 + Add school + P04 first, `schools.status` with suspend, 2-step
sign-in in the next slice). Slice 1 is built; what is left is in docs/BACKLOG.md.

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
Import schools, the school's web address as a sub-domain (today schools sign in at the one
address; the "web address" column shows `/apply/<slug>` until per-school addresses exist).

## How to start

1. `npm run db:migrate`
2. `npm run console:owner -- you@example.com "Your Name"` and open the printed link (24 hours).
3. Choose a password; you land on `/console/schools`. Sign in again later at `/console/sign-in`.
