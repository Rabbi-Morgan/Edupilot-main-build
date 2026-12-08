# Data model

Every table except `schools` carries `school_id` and has a row-level security policy.
Migrations are in `drizzle/`. Table definitions are in `src/db/schema/`.

## Tables

| Table | Added in | Tenant scoped | RLS policy | Purpose |
|---|---|---|---|---|
| schools | S0 | is the tenant | `schools_current_school` (read own row only) | One row per school |
| school_notes | S0 | yes | `school_notes_current_school` | **REMOVABLE** example proving isolation |
| users | S1 | yes | `users_current_school` | People who can sign in to one school |
| groups | S1 | yes | `groups_current_school` | Permission groups (11 standard ones seeded per school) |
| user_groups | S1 | yes | `user_groups_current_school` | Who is in which group (a person can be in several) |
| group_permissions | S1 | yes | `group_permissions_current_school` | What each group may do (the Permissions matrix) |
| sign_in_tokens | S1 | yes | `sign_in_tokens_current_school` | One-time sign-in links and codes (hashed) |
| sessions | S1 | yes | `sessions_current_school` | Signed-in devices |
| audit_log | S1 | yes | `audit_log_current_school` | Who did what, when, old and new value. Append-only |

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

### users (S1)

| Column | Type | Notes |
|---|---|---|
| id | uuid, primary key | |
| school_id | uuid, not null | FK → schools.id, cascade |
| email | text, not null | stored lower-case; unique per school (`users_school_email_unique`); indexed for sign-in |
| full_name | text, not null | |
| status | text, not null | `invited` (default) · `active` (has signed in) · `disabled` (cannot sign in) |
| last_sign_in_at | timestamptz | |
| created_at | timestamptz, not null | |

The same email may exist at two schools (two separate accounts). Sign-in emails go to each.

### groups (S1)

| Column | Type | Notes |
|---|---|---|
| id | uuid, primary key | |
| school_id | uuid, not null | FK → schools.id, cascade |
| key | text, not null | stable code name, e.g. `class_teacher`; unique per school |
| name | text, not null | shown on screen, e.g. "Class Teacher" |
| created_at | timestamptz, not null | |

### user_groups (S1)

`school_id`, `user_id` (FK users, cascade), `group_id` (FK groups, cascade), `created_at`.
Primary key (`user_id`, `group_id`).

### group_permissions (S1)

`school_id`, `group_id` (FK groups, cascade), `permission` (text, a key from
`src/features/permissions/catalogue.ts`). Primary key (`group_id`, `permission`).
A person may do something if **any** of their groups has the permission (the union).

### sign_in_tokens (S1)

| Column | Type | Notes |
|---|---|---|
| id | uuid, primary key | |
| school_id, user_id | uuid, not null | FKs, cascade |
| link_hash | text, not null, unique | sha256 of the link token; the token itself is only in the email |
| code_hash | text, not null | sha256 of `<token id>:<6-digit code>` |
| failed_attempts | integer, not null | wrong codes so far; 5 blocks the email's open tokens |
| expires_at | timestamptz, not null | 10 minutes after sending |
| used_at | timestamptz | set when used; a token works once |
| created_at | timestamptz, not null | used for the "3 emails per 10 minutes" limit |

### sessions (S1)

| Column | Type | Notes |
|---|---|---|
| id | uuid, primary key | |
| school_id, user_id | uuid, not null | FKs, cascade |
| token_hash | text, not null, unique | sha256 of the cookie value |
| device | text, not null | e.g. "Chrome on Windows" |
| created_at, last_seen_at | timestamptz, not null | `last_seen_at` updated at most once an hour |
| expires_at | timestamptz, not null | 30 days after last use (sliding) |
| revoked_at | timestamptz | set on sign-out |

### audit_log (S1)

| Column | Type | Notes |
|---|---|---|
| id | uuid, primary key | |
| school_id | uuid, not null | FK → schools.id, cascade; index (`school_id`, `created_at`) |
| actor_user_id | uuid | FK → users.id, **set null** on delete, so the entry outlives the person |
| actor_name | text, not null | name at the time, e.g. "Grace Adeyemi", "Setup command", "Unknown" |
| action | text, not null | area + verb, e.g. `auth.signed_in`, `user.groups_changed`, `permission.changed` |
| summary | text, not null | the sentence shown in the Action column |
| record_type, record_id, record_label | text | what was changed, e.g. `user`, its id, "Dara Director" |
| old_value, new_value | jsonb | before and after |
| source | text, not null | "School app" (default) or "Command line" |
| result | text, not null | `done` or `blocked` (e.g. 5 wrong codes) |
| created_at | timestamptz, not null | |

## Seeding groups and permissions

`drizzle/0003_s1_rls.sql` defines `edupilot_seed_school(school_id, reset_permissions)`. A
trigger on `schools` runs it for every new school, so each school starts with the 11 standard
groups and the default permissions. "Reset to default" on the Permissions page runs it again
with `reset_permissions = true`. The defaults are listed in `docs/sprints/S1/data-and-api.md`.

## Database roles

| Role | Login | Used for |
|---|---|---|
| connecting user (`postgres` on Supabase) | yes | migrations, health check, test setup; owns the tables |
| `edupilot_app` | no | switched to inside `withSchool()`; row-level security applies to it |

`edupilot_app` grants:

| Table | Grants | Why not more |
|---|---|---|
| schools | SELECT | schools are created by operators, not the app |
| school_notes | SELECT, INSERT, UPDATE, DELETE | example table |
| users, groups | SELECT, INSERT, UPDATE | people and groups are turned off, never deleted |
| user_groups, group_permissions | SELECT, INSERT, DELETE | membership and ticks are added or removed |
| sessions | SELECT, UPDATE | created by the sign-in path (owner connection, see ARCHITECTURE) |
| sign_in_tokens | SELECT | only the sign-in path writes them |
| audit_log | SELECT, INSERT | **append-only**: the app can never change or delete history |

Plus `USAGE` on schema `public` and `EXECUTE` on `edupilot_seed_school`.
