# S17 — where to edit

| I want to change… | Edit this | Notes |
|---|---|---|
| Template columns, how session / term / score are read, row and size limits | `src/features/history/rules.ts` | Pure functions; tested |
| Check, import, duplicates, undo, the pupil's past results | `src/features/history/service.ts` | `data.import`; audited |
| Import screen (3 steps) | `src/features/history/ui/ImportHistory.tsx` | Same look as the pupils import |
| Data Centre pages | `src/app/(app)/data/` | Menu: `dataLinks` in `src/app/(app)/layout.tsx` |
| Past results on the pupil record | `src/app/(app)/pupils/[id]/page.tsx` | |
| Rate limits (how many, how long) | `LIMITS` in `src/features/operations/rate-limit.ts` | Used in auth, practice, result-links actions |
| Error alerts (quiet time, what is recorded) | `src/features/operations/errors.ts` | Called from `src/instrumentation.ts` and the tick |
| Uptime check (what counts as down, tick age) | `src/app/health/check/route.ts` | |
| Security headers | `next.config.ts` | |
| Backup, restore, drill | `scripts/backup/` | `lib.mjs` has the encryption and pg tool helpers |
| Backup times and how long they are kept | `.github/workflows/backup.yml` | Times are UTC (Lagos is UTC+1) |
| Load test size and limits | `tests/load/load-6x.test.ts` | Workflow: `.github/workflows/load-test.yml` |
| Checklists and guides | `docs/operations/` | |
