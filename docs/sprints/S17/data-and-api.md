# S17 — data and API

Migrations: `drizzle/0034_s17_operations_history.sql` (tables) and `drizzle/0035_s17_rls.sql`
(RLS, grants, `data.import` for Administrator and Administration, seed function copied
forward and run for existing schools).

## Tenant tables
| Table | Purpose |
|---|---|
| import_batches | One past-results import: kind `history`, file name, file text, accepted, rejected, `committed` or `undone`, run by / at, undone by / at. edupilot_app: SELECT, INSERT, UPDATE |
| history_results | One imported result: batch (cascade), pupil (cascade), session name, term 1–3, class name, subject, score (0–100, one decimal, or empty), grade, comment. edupilot_app: SELECT, INSERT, DELETE |

RLS policies copied from school_notes.

## Central operations tables (no school_id, "CENTRAL OPERATIONS DATA")
RLS on, no policy, no grant to edupilot_app; used on the owner connection.

| Table | Purpose |
|---|---|
| rate_limit_hits | key (sha256 of limit name + subject), window start, hits |
| app_errors | happened at, fingerprint, place (path with ids removed), message (first line), digest, alerted |
| job_runs | job name, finished at, detail (JSON text) |

## Permission
`data.import`: "Import past results and undo imports".

## Pages, actions, routes
| What | Who | Figma |
|---|---|---|
| /data/import | data.import | A18.3, A18.5 |
| /data/imports | data.import | A18.6 |
| Past results section on /pupils/[id] | pupils.view | none (DESIGN-GAPS #150) |
| checkHistoryAction, runHistoryAction, undoHistoryAction | data.import; audit `history.imported`, `history.import_undone` | |
| GET /data/import/template, /data/imports/[id]/file | data.import | |
| GET /health/check | public | |

## Environment and secrets
| Name | Where | Purpose |
|---|---|---|
| ALERT_EMAIL | `.env.local`, Vercel | Who receives error alerts (optional) |
| BACKUP_DATABASE_URL | GitHub secret | Database the Backup workflow dumps |
| BACKUP_PASSPHRASE | GitHub secret, owner's password manager | Encrypts and decrypts backups |

## Commands
`npm run backup`, `npm run restore`, `npm run backup:drill`, `npm run test:load`.
