# S1 — data and API

## Tables added

All tenant-scoped (`school_id`), with row-level security and a tenant-isolation test
(`tests/s1-tenant-isolation.test.ts`).

| Table | Migration | Notes |
|---|---|---|
| users | `drizzle/0002_s1_auth_groups_audit.sql` | email unique per school; status invited / active / disabled |
| groups | same | 11 standard groups per school, seeded by `edupilot_seed_school` |
| user_groups | same | a person can be in several groups |
| group_permissions | same | the Permissions matrix |
| sign_in_tokens | same | hashed link + code, 10 minutes, used once |
| sessions | same | hashed cookie token, 30 days sliding |
| audit_log | same | append-only for the app role |

Grants, policies, the seed function and its trigger: `drizzle/0003_s1_rls.sql`.
Full column lists: `docs/DATA-MODEL.md`.

## Permissions

| Key | Matrix label | Locked |
|---|---|---|
| pupils.view | View pupils | |
| pupils.edit | Edit pupils and families | |
| attendance.take | Take attendance | |
| scores.enter | Enter scores | |
| results.approve | Approve results | |
| fees.view | View fees and revenue | yes: Director, Accountant |
| payments.confirm | Confirm payments | yes: Director, Accountant |
| users.view | View users and groups | (new, not in Figma) |
| users.manage | Manage users and roles | Administrator always keeps it |
| audit.view | View audit log | |
| data.export | Export data | |

Only `users.view`, `users.manage` and `audit.view` protect anything in S1. The others are in
place so later sprints can use them without changing the matrix.

## Default permissions per group

From Figma A04.2 where Figma shows the group; **proposed** (owner to confirm) where it does not.

| Group | Default permissions | Source |
|---|---|---|
| Administrator | view + edit pupils, view + manage users, audit log, export | Figma |
| Director / Head of School | view pupils, approve results, fees, confirm payments, view users, audit log, export | Figma (+ view users) |
| Management | view pupils, approve results, view users | **proposed** |
| Administration | view + edit pupils, take attendance | Figma |
| Accountant | fees, confirm payments | Figma |
| Registrar | view + edit pupils | **proposed** |
| Class Teacher | view pupils, take attendance, enter scores | Figma |
| Subject Teacher | view pupils, enter scores | **proposed** |
| Gate Staff | take attendance | **proposed** |
| Parent | none yet (S11 gives parents their own pages) | — |
| Pupil | none yet | — |

## Pages, actions and endpoints added

See `docs/API.md` for the full list with permissions and audit records. In short:

| Path | Purpose |
|---|---|
| /sign-in, /sign-in/check, /welcome | Sign-in (Figma A02.1–A02.3) |
| GET /auth/link | Emailed-link sign-in |
| /access/users, /access/users/[id], /access/groups | Users and groups |
| /access/permissions | Permissions matrix |
| /access/audit | Audit log |
| /account/sessions | Your sessions |
| /no-access | Refusal page |
| /dev/mail | Dev inbox (development only) |

Server actions: `src/features/auth/actions.ts`, `src/features/users/actions.ts`,
`src/features/permissions/actions.ts`.
