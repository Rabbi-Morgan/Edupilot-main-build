# Architecture

## Folder map

See the folder map in `CLAUDE.md`. The rule of thumb is: one feature per folder, small files.
Future sprints add feature folders under `src/features/<feature>/` (data functions, server
actions, feature components) and routes under `src/app/`.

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

What is outside isolation: `getDb()` used directly (migrations, `/health`, test setup). Later,
the Platform Console (no sprint yet) will need a deliberate cross-school path; design it then.

Proof: `tests/tenant-isolation.test.ts` (school A never sees school B, including when the
filter is forgotten, when writing, updating and deleting).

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
`--brand-*` group; `<html data-theme="indigo|teal|rose">` picks one. Components live in
`src/components/<Name>/` with a CSS Module each and only use variables.

## Database connection

Dev uses Supabase through the **session pooler** (`aws-0-eu-central-1.pooler.supabase.com:5432`),
because the direct host `db.<ref>.supabase.co` only has an IPv6 address and this machine
cannot reach IPv6. Session mode keeps one server connection per client connection, which
`SET LOCAL ROLE` needs. Do not switch to the transaction pooler (port 6543) without
re-running the tenant tests.
