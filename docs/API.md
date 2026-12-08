# API

Edupilot uses Next.js server components and server actions. List every server action and
route handler here as it is added, with the permission it needs.

## Pages

| Path | Added in | Who can open it | Purpose |
|---|---|---|---|
| /health | S0 | anyone | App and database status |
| /dev/components | S0 | development only (404 in production) | Component preview |
| /dev/components/app-shell | S0 | development only (404 in production) | AppShell layout preview |
| / | S0 | anyone | Redirects to /health until S1 |

## Server actions

| Action | File | Added in | Permission | Audit record | Purpose |
|---|---|---|---|---|---|

## Route handlers (HTTP endpoints)

| Method | Path | Added in | Permission | Purpose |
|---|---|---|---|---|
