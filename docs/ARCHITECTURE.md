# Architecture

## Folder map

See the folder map in `CLAUDE.md`. The rule of thumb is: one feature per folder, small files.
Each feature has a folder under `src/features/<feature>/`: `service.ts` (rules and queries,
permission checks), `actions.ts` (server actions: thin wrappers), `ui/` (feature components).
Routes live under `src/app/`; signed-in pages under `src/app/(app)/`.

## Request flow

```
Browser
  → Next.js route (src/app/...)              server component or server action
    → permission check (from S1)             on the server, never only in the UI
    → withSchool(schoolId, tx => ...)        src/db/tenant.ts
        BEGIN
        set_config('app.school_id', <id>, true)   setting lives for this transaction only
        SET LOCAL ROLE edupilot_app                role that row-level security applies to
        ... your queries ...
        COMMIT                                     setting and role reset automatically
  ← HTML / data
```

S26: before any page, `src/proxy.ts` reads the `Host` header (with `ROOT_DOMAIN` set):
`<slug>.edu-pilot.net` is a school's own address, `app.` the shared one ("Find your school"),
`console.` and `practice.` their own; requests for another site are redirected there. Old school
addresses forward in the root layout. A sign-in cookie only counts at its own school's address
(`getActor`). Without `ROOT_DOMAIN` there is one address, as before. See
`docs/operations/school-addresses.md`.

At server start, `src/instrumentation.ts` calls `getEnv()`. If `DATABASE_URL` is missing the
server stops with a message telling you to copy `.env.example` to `.env.local`.

## How tenant isolation works

Two layers. Either one alone would stop most leaks; together they make a leak need two bugs.

1. **One door in the code.** Every query on a tenant table goes through
   `withSchool(schoolId, work)`. It refuses to run without a valid school id. From S1 the
   school id comes from the signed-in user's session, never from the request body.

2. **Postgres row-level security (RLS).** Each tenant table has a policy such as:

   ```sql
   USING (school_id = nullif(current_setting('app.school_id', true), '')::uuid)
   ```

   The app connects as the database owner (needed for migrations). Owners and superusers
   skip RLS, so `withSchool` switches to the restricted role `edupilot_app` inside the
   transaction. That role only sees rows whose `school_id` equals `app.school_id`. If the code
   forgets `where school_id = ...`, Postgres still filters. If `app.school_id` is not set,
   the comparison is with NULL and no row matches (fails closed). Inserting or updating a row
   for another school fails the `WITH CHECK` clause.

Why `SET LOCAL` and `set_config(..., true)`: both end with the transaction. Connections are
pooled, so a plain `SET` would leak one school's id to the next request on that connection.

What is outside isolation: `getDb()` used directly (migrations, `/health`, test setup, the
`admin:create` command), the **sign-in path** (S1, below) and the **Platform Console**
(`src/features/platform/`, see "Platform Console" below).

Proof: `tests/tenant-isolation.test.ts` (school A never sees school B, including when the
filter is forgotten, when writing, updating and deleting).

## Sign-in, sessions and permissions (S1; passwords from 2026-12-10)

```
Administrator → users/service.ts inviteUser / sendInvitation (withSchool): invited account,
            account_links row (hashed token, 30 days), audit "auth.invitation_sent" → email
GET /invite?token → account-links.ts findOpenLink (CROSS-SCHOOL): shows "Set your password",
            uses nothing up
button    → acceptInvitationAction → spendPasswordLink: password rules → argon2id hash →
            mark link used, save user_passwords, user active, end other sessions, audit
            "auth.invitation_accepted" → session + cookie
/sign-in  → signInAction → rate limits → sign-in.ts signInWithPassword: accountsFor(identifier:
            username, email or a child's School ID; CROSS-SCHOOL, owner connection) → verify
            argon2id → wrong: count, lock after 10 for 15 minutes ("auth.locked") → right:
            create session (sessions.ts), audit "auth.signed_in" → cookie
/forgot-password → after the response: reset link (1 hour) to each matching account
GET /reset-password?token → same as /invite; button → spendPasswordLink ("auth.password_reset")
every page → current-user.ts getActor(): cookie → findSession() (CROSS-SCHOOL lookup by
            token hash) → loadActor(): the person's groups and the union of their
            permissions, read with withSchool(<their school>)
```

- **Passwords** live in `user_passwords`, which has row-level security on and **no grant** for
  `edupilot_app`: no page or Administrator can read a hash. Only `sign-in.ts`,
  `account-links.ts` and `my-password.ts` (change your own password) use it, on the owner
  connection.
- **Why cross-school there:** before sign-in nobody knows which school the person belongs
  to. Only `src/features/auth/sign-in.ts`, `account-links.ts`, `sessions.ts` and the public application form
  (`src/features/admissions/public.ts`, school found by the slug in `/apply/<slug>`, S4) do
  this; all are marked "CROSS-SCHOOL ACCESS". From `loadActor()` onwards, every query uses `withSchool()` with the
  school from the session, never from the request.
- **The Actor:** `{ userId, schoolId, fullName, groups, permissions }`. `permissions` is the
  union of all the person's groups.
- **Two checks, both on the server:** pages call `requirePermission("users.view")` (redirects to
  `/no-access`); service functions call `assertCan(actor, "users.manage")` (throws). Server
  actions only call services, so a hand-made POST is refused like a hidden button.
- **Permission keys** live in `src/features/permissions/catalogue.ts`. The groups each school
  starts with, and their default permissions, live in the SQL function `edupilot_seed_school`
  (`drizzle/0003_s1_rls.sql`), run by a trigger whenever a school is added.
- **Audit:** `recordAudit(tx, {...})` inside the same transaction as the change, so a change
  and its audit row are saved together or not at all. The app role cannot update or delete
  audit rows.
- **Email:** `src/features/email/send.ts`. Without `RESEND_API_KEY`, emails go to the terminal
  and `/dev/mail` instead of being sent.

## Platform Console (owner accounts, cross-school path)

Design and the owner's OK: `docs/PLATFORM-CONSOLE.md`.

```
npm run console:owner → platform_owners row + one-time link (platform_tokens, 24 hours)
GET /console/password?token → shows the form; button → setOwnerPassword (argon2id) → session
/console/sign-in → consoleSignInAction → rate limit → signInOwner (5 wrong → 15-minute lock)
            → half-open platform_sessions row (10 minutes) → cookie edupilot_console (path /console, strict)
/console/two-step → authenticator code or recovery code (two-step.ts; QR set-up the first time)
            → session verified, 12 hours
every /console page → requireOwner(): console cookie → findOwner() (verified sessions only);
            changes also assertOwnerRole (Support views only); no school cookie is read
Add school → addSchool: one owner transaction: schools row (status onboarding; the trigger adds
            groups and defaults) → platform_audit → withSchool(new school, that transaction):
            first Administrator, invitation link, school audit_log → commit → invitation email
```

- Owners are not school users: separate tables, sessions and cookie. A school account cannot
  reach the console whatever its permissions (tests/platform-console.test.ts).
- **CROSS-SCHOOL ACCESS: platform console.** `schools.ts` reads every school's name, slug,
  status and counts (pupils, Administrators) on the owner connection. It never reads a school's
  records; that will be Support access (P03), with the school's consent.
- Every owner action writes `platform_audit` in the same transaction (`recordPlatformAudit`).
- S19 **feature switches and status reach the school app through `loadActor`**
  (`permissions/actor.ts`): it reads the school's own row and removes the permissions of a
  switched-off module (`school-features/rules.ts`), or all but `attendance.gate` while the school
  is suspended. The (app) layout sends a suspended school's people to `/gate` or
  `/school-suspended` and shows the Grace period banner to Administrators.
- `schools.status` `suspended` is checked in `sign-in.ts` (no sign-in or reset), `sessions.ts`
  (signed out at the next page) and `account-links.ts` (no links). The first accepted invitation
  turns `onboarding` into `active`.

## Adding a tenant table (checklist)

1. Add `src/db/schema/<table>.ts` with a `school_id` column referencing `schools.id`; export it
   from `src/db/schema/index.ts`.
2. `npm run db:generate` to create the table migration.
3. `npx drizzle-kit generate --custom --name=<table>_rls` and copy the `school_notes` grant and
   policy from `drizzle/0001_tenant_rls.sql`.
4. Add a tenant-isolation test for the table.
5. Add the table to `docs/DATA-MODEL.md`.

## Styling and design tokens

`src/styles/tokens.css` holds every Figma variable as a CSS variable. The school theme is the
`--brand-*` group; `data-theme="indigo|teal|rose"` picks one. `<html>` is always indigo (sign-in
pages do not know the school); the signed-in layout reads the school's theme from
`school_profiles` and puts `data-theme` on the AppShell, so every page inside follows it (S2). Components live in
`src/components/<Name>/` with a CSS Module each and only use variables.

## Files and uploads (S2, S3)

Logos and pupil photos are stored in Postgres (`bytea`) and served by route handlers that check
the person and the school first (`/school/logo`, `/pupils/[id]/photo`). Pupil photos are
cropped and shrunk in the browser (canvas) before upload, so the server only receives a small
JPEG; it still checks the size and the file's first bytes. CSV imports are read on the server
from the uploaded text (`src/lib/csv.ts`); nothing is saved until the person presses Import.

## Errors a person should see

Services throw `InputError` (`src/lib/input-error.ts`; S2's `SetupInputError` is the same idea)
for a mistake the person can fix, and `ForbiddenError` from `assertCan`. Server actions turn
those two into `{ error }` for the form; anything else is a bug and fails loudly.

## Database connection

Dev uses Supabase through the **session pooler** (`aws-0-eu-central-1.pooler.supabase.com:5432`),
because the direct host `db.<ref>.supabase.co` only has an IPv6 address and this machine
cannot reach IPv6. Session mode keeps one server connection per client connection, which
`SET LOCAL ROLE` needs. Do not switch to the transaction pooler (port 6543) without
re-running the tenant tests.
