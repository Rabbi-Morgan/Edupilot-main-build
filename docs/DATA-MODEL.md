# Data model

Every table except `schools` carries `school_id` and has a row-level security policy.
Migrations are in `drizzle/`. Table definitions are in `src/db/schema/`.

## Tables

| Table | Added in | Tenant scoped | RLS policy | Purpose |
|---|---|---|---|---|
| schools | S0 | is the tenant | `schools_current_school` (read own row only) | One row per school |
| school_notes | S0 | yes | `school_notes_current_school` | **REMOVABLE** example proving isolation |

### schools

| Column | Type | Notes |
|---|---|---|
| id | uuid, primary key | `gen_random_uuid()` |
| name | text, not null | e.g. "Wakefield International School" |
| slug | text, not null, unique | short name for URLs, e.g. `wakefield` |
| created_at | timestamptz, not null | defaults to now() |

Seed: Wakefield International School (`wakefield`), inserted by `drizzle/0000_init.sql`.

### school_notes (REMOVABLE)

| Column | Type | Notes |
|---|---|---|
| id | uuid, primary key | |
| school_id | uuid, not null | FK → schools.id, on delete cascade; indexed |
| body | text, not null | |
| created_at | timestamptz, not null | defaults to now() |

## Database roles

| Role | Login | Used for |
|---|---|---|
| connecting user (`postgres` on Supabase) | yes | migrations, health check, test setup; owns the tables |
| `edupilot_app` | no | switched to inside `withSchool()`; row-level security applies to it |

`edupilot_app` grants: `USAGE` on schema `public`; `SELECT` on `schools`;
`SELECT, INSERT, UPDATE, DELETE` on `school_notes`.
