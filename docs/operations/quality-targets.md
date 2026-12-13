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

## One large school: 12,000 pupils and 5,000 staff

Measured by `tests/load/load-large.test.ts` in the "Load test" workflow (run #11, commit
3f19379, 13 December 2026). One school with 12,000 pupils in 240 classes (12 classes × 20
arms), 5,000 staff accounts and records, 12,000 parent accounts, 120,000 results and 12,000
invoices. Pages were loaded 12 times, 4 at once; the limit for a page is 2 seconds.

| What | Measured | Limit |
|---|---|---|
| Users, Groups, Staff, Pupils lists (first page, last page, search) | 21–129 ms | 2,000 ms |
| Home dashboard: Director / Administrator | 983 ms / 1,004 ms | 2,000 ms |
| Home dashboard (Director) with 12,000 invoices | 1,329 ms | 2,000 ms |
| Attendance monitor, today | 429 ms | 2,000 ms |
| Gate scan, 95th percentile (2,000 scans, 8 at once) | 55 ms | 1,000 ms |
| Results approval list, 240 classes | 1,025 ms | 2,000 ms |
| Score entry list (2,400 sheets) / one score sheet | 10 ms / 12 ms | 2,000 ms |
| Fees overview | 1,101 ms | 2,000 ms |
| Report cards, all 12,000 (4 classes at once) | 1.3 s | 600 s |
| Issue invoices for 12,000 pupils (one click) | 13.2 s | 300 s |
| Pupil import, slowest file of 2,000 | 0.8 s | 300 s |
| Parent accounts for 12,000 guardians (one click) | 4.0 s | 300 s |
| Invite everyone waiting, 17,000 people (the click) | 0.3 s | 10 s |
| Background invitations, one batch of 200 | 0.6 s (all 17,000 in about 7 hours) | 120 s |
| Promotion proposal, 12,000 pupils | 1.1 s | 300 s |

What changed to get there (branch `large-school`): people lists page 50 at a time; "Invite
everyone" queues invitations and the message tick sends 200 every 5 minutes; parent accounts
are made in bulk; gate counts, results lists, invoice loading and the home fee totals are
worked out in the database or grouped once instead of per row.

## 100 schools at exam-week peak

Measured by `tests/load/load-100.test.ts` in the "Load test" workflow (run #13, commit
7661dcd). 100 schools of 300 pupils (30,000 pupils), 12 classes and 10 subjects each, in one
database. The app runs as 8 servers (8 connection pools of 5), as the host would start several
copies at peak.

| What | Measured | Limit |
|---|---|---|
| Score sheet save and submit, 95th percentile (12,000 sheets of ~25 pupils, 200 at once) | 897 ms (median 703 ms; all 12,000 in 0.7 min) | 2,000 ms |
| Opening a score sheet during those saves | 864 ms | 2,000 ms |
| Comments save (2,400 class saves, class teacher and Head of School, 200 at once) | 964 ms | 2,000 ms |
| Report cards, one class, with 100 Directors at once | 615 ms | 2,000 ms |
| Approve and build all 30,000 report cards (100 schools at once) | 6.4 s | 600 s |
| Message job, one run over 100 schools (3,000 absence emails, 1,000 invitations) | 2.3 s, every school reached, 0 errors | 4 min |

Before going live with many schools, the hosting must match what was tested: the Supabase
connection pooler in transaction mode and a database plan with enough connections for every
copy of the app (8 copies × 5 here).
