# Quality targets (brief section 20.1)

Measured 2026-12-10 for S17. Repeat before each term: run Actions → Load test, run
`npm run backup:drill`, and update this page.

Load test conditions: GitHub Actions runner (2 CPUs) with PostgreSQL 17 on the same machine.
**Six schools at Wakefield's size, all at once**: 2,100 pupils, 342 staff accounts, 21,000
first-term subject results (`tests/load/load-6x.test.ts`, run #4 of the "Load test" workflow,
commit 5fe3447). Production adds the network between Vercel and Supabase (tens of
milliseconds per query), so expect the production numbers to be a few times higher. The limits
leave room for that.

| # | Target | How it was measured | Result | Status |
|---|---|---|---|---|
| 1 | **Gate scan** under 1 s; no scan lost offline | 600 scans (look up the card + record arrival), 24 phones at once across six schools | 95th percentile 300 ms, median 146 ms | Met on the server. **Offline is not met**: with no signal the phone says "Nothing was recorded" and staff use the paper list (BACKLOG: offline queue). Owner: time a real scan on the gate phone at the gate |
| 2 | **Page speed**: 95% of loads under 2 s on a mid-range Android phone | Server work for the home dashboard and the pupil list, 120 loads, 12 at once | 95th percentile 295 ms | Server part met. Owner: time five pages on a mid-range Android phone on the school's network after go-live and add the numbers here |
| 3 | **Result day**: 350 report-card PDFs in under 10 minutes; 500 parents opening links in one hour with no errors | Every class's report cards in all six schools at once (2,100 cards); 500 parents: check the four digits, then open the card, 25 at once | Cards: 0.5 s for 2,100. Links: 500 opened, 0 errors, 95th percentile 253 ms | Met. The PDF itself is made by the browser's Print → Save as PDF, one class at a time, on the office computer |
| 4 | **Correctness**: hand-calculated samples | Automated tests of totals, grades, averages, positions, fees, promotion averages, past-results averages (S7–S17 test files, every push) | All pass in CI | Met |
| 5 | **Availability**: 99.5% in school hours | `/health/check` built; outside uptime checker set up by the owner (`go-live.md` §4) | Not measurable before go-live | Owner: set up the checker; read its monthly report into this page |
| 6 | **Data safety**: no loss beyond 1 hour; restore proven each term | Hourly backups 06:00–19:00 on school days plus nightly; `npm run backup:drill` | Drill passed on the dev database and in CI (`restore-drills.md`) | Met in development. Owner: add the GitHub secrets and run the first production drill |
| 7 | **Security**: no parent sees another family's pupil; no unauthorised group action | Tenant-isolation and permission tests in every sprint; parent ownership tests (S11); security review | All pass in CI; review found nothing blocking (`security-review.md`) | Met |

"Each target applies to every school and must still hold when several schools peak at the
same time": targets 1–3 were measured with six schools at once.
