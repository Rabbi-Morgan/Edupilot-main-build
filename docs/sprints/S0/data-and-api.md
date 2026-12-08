# S0 — data and API

## Tables added

| Table | Tenant scoped | Migration | Notes |
|---|---|---|---|
| schools | is the tenant | `drizzle/0000_init.sql` | Seeded with Wakefield International School |
| school_notes | yes (`school_id`) | `drizzle/0000_init.sql` | REMOVABLE example for isolation tests |

Row-level security, the `edupilot_app` role and grants: `drizzle/0001_tenant_rls.sql`.
Full column lists: `docs/DATA-MODEL.md`.

## Pages and endpoints added

| Path | Purpose |
|---|---|
| /health | App and database status |
| /dev/components | Component preview (development only) |
| /dev/components/app-shell | AppShell preview (development only) |
| / | Redirects to /health |

No server actions or HTTP endpoints yet. See `docs/API.md`.
