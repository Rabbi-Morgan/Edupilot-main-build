# S2 — data and API

## Tables added

All tenant-scoped (`school_id`), with row-level security (copy of the `school_notes` policy),
grants to `edupilot_app`, and a tenant-isolation test (`tests/s2-tenant-isolation.test.ts`).
Created in `drizzle/0004_s2_school_setup.sql`; grants, policies and the seed function in
`drizzle/0005_s2_rls.sql`, plus `0006_s2_profile_insert_grant.sql` (INSERT on school_profiles, needed
when "Reset to default" re-runs the seed function as the app role). Full column lists: `docs/DATA-MODEL.md`.

| Table | App role may | Notes |
|---|---|---|
| school_profiles | select, insert, update | One row per school (`school_id` is the key). Contact details, theme, bank account, logo (`bytea`) |
| academic_sessions | select, insert, update, delete | "2026/27"; name unique per school |
| terms | select, insert, update, delete | 3 per session; `status` upcoming / open / closed; unique index: one `open` per school |
| classes | select, insert, update, delete | name unique per school; `level` from `src/features/setup/levels.ts` |
| class_arms | select, insert, update, delete | "A", "B"; unique per class |
| subjects | select, insert, update, delete | unique per (school, level, name) |
| grade_bands | select, insert, update, delete | grade, min_score, max_score, remark |
| rubric_levels | select, insert, update, delete | position (1 = lowest), label, meaning |
| notification_settings | select, insert, update | (school_id, type) key; no row = on |

`schools` gained `GRANT UPDATE (name)` and an update policy limited to the current school, so
the profile form can rename the school and nothing else.

## Seed function

`edupilot_seed_school(school, reset_permissions)` (redefined in 0005) now also:
- gives `school.manage` to Administrator and Director;
- creates the `school_profiles` row (theme Indigo);
- adds default grade bands (A 70–100 Excellent, B 60–69 Very good, C 50–59 Good, D 45–49 Fair,
  E 40–44 Pass, F 0–39 Needs support) and rubric levels (Emerging, Developing, Secure,
  Exceeding) if the school has none.
0005 ran it once for every existing school, so Wakefield has them.

## Permission

| Key | Matrix label | Default groups |
|---|---|---|
| school.manage | Manage school setup | Administrator, Director / Head of School |

Reading the theme, term chip and logo needs only a signed-in person of the school.

## Pages

| Route | Permission | Figma |
|---|---|---|
| `/setup` | school.manage | redirects to `/setup/profile` |
| `/setup/profile` | school.manage | A03.1, A03.m1 |
| `/setup/terms` | school.manage | A03.2, A03.m2 |
| `/setup/classes` | school.manage | A03.3, A03.m3 |
| `/setup/grading` | school.manage | tables from A07.6, A07.20 |
| `/setup/notifications` | school.manage | none (gap #28) |
| `GET /school/logo` | signed in | serves the school's logo with a strict CSP; 401 / 404 otherwise |

## Server actions (`src/features/setup/actions.ts`)

Each gets the person with `requireActor()`; the service it calls starts with
`assertCan(actor, "school.manage")` and writes the audit record in the same transaction.

| Action | Service | Audit action |
|---|---|---|
| saveProfileAction | `updateProfile` | school.profile_updated (changed fields only) |
| uploadLogoAction / removeLogoAction | `setLogo` / `removeLogo` | school.logo_changed / school.logo_removed |
| createSessionAction | `createSession` | session.created |
| updateTermDatesAction | `updateTermDates` | term.dates_changed |
| openTermAction / closeTermAction | `openTerm` / `closeTerm` | term.opened / term.closed |
| saveClassAction | `createClass` / `updateClass` | class.created / class.updated |
| addSubjectAction / removeSubjectAction | `addSubject` / `removeSubject` | subject.added / subject.removed |
| saveGradeBandsAction | `saveGradeBands` | grading.bands_saved |
| saveRubricAction | `saveRubricLevels` | grading.rubric_saved |
| setNotificationAction | `setNotificationSwitch` | notification.switched |

## For later sprints

- `getCurrentTerm(schoolId)` — the open term (S5 attendance, S7 scores).
- `isNotificationEnabled(schoolId, type)` — S10 sender.
- `getGrading(actor)` — S7 starts per-level schemes from these.
- `listClasses(actor)` — S3 puts pupils into arms.
