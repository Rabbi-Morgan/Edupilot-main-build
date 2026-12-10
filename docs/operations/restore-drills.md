# Restore drills

Brief target: "no loss beyond 1 hour; restore proven each term". Run `npm run backup:drill`
(backup → restore into a brand-new database → check every table's row count → drop it) at
the start of every term and write the result here.

| Date | Database | Tables | Rows | Backup | Restore | Check | Result | By |
|---|---|---|---|---|---|---|---|---|
| 2026-12-10 | Development (Supabase, eu-central-1 pooler, from the owner's computer) | 79 | 168 | 65.5 s | 175.1 s | 15.8 s | Passed: every table's row count matched | Claude (S17) |
| 2026-12-10 | CI (GitHub Actions, PostgreSQL 17, fresh migrations) | all | seed | — | — | — | Passed (Backup workflow, drill job, run #1) | CI |

The development times are long because every statement crosses the internet to Supabase; in
GitHub Actions or on Vercel the same steps take seconds. Production: first drill at go-live
(`go-live.md` section 4).
