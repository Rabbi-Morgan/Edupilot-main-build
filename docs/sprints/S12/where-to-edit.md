# S12 — where to edit

| I want to change… | Edit this | Notes |
|---|---|---|
| Seat warnings (80% / 95%), licence warning (30 days) | `src/features/transport/rules.ts` | `seatLevel()`, `licenceState()` |
| What "full term" and "manual" bill | `rules.ts` → `billsForTerm()` | Used by `busLinesForTerm()` |
| The invoice line name ("Transport · Zone B") | `rules.ts` → `busLineName()` | |
| Which bus lines go on an invoice | `src/features/transport/fees.ts` → `busLinesForTerm()` | Called by `issueInvoices()` in `src/features/fees/invoices.ts` |
| Zone fee rules, the mid-term rule setting | `fees.ts` → `saveZoneFee()`, `saveMidTermRule()` | Rule stored in `school_profiles.bus_mid_term_rule` |
| Buses, crew, zones, routes, stops | `src/features/transport/setup.ts` | Pages under `src/app/(app)/transport/` |
| Who can be a driver or assistant | `setup.ts` → `crewCandidates()`, `saveCrew()` | Staff category `drivers_support` |
| Assigning, moving, taking pupils off | `src/features/transport/assignments.ts` | Full bus refusal is in `assignPupil()` |
| Mid-term charges and credits | `src/features/transport/midterm.ts` | Lines land on the open term's invoice |
| Routes list and route detail numbers | `src/features/transport/overview.ts` | `busesOf()` also feeds the parent portal |
| Who sees which transport page, the Transport menu | `src/features/transport/access.ts` | Menu is added in `src/app/(app)/layout.tsx` |
| Seat and licence chips | `src/features/transport/ui/chips.tsx` | |
| What the parent sees | `src/app/(app)/parent/more/page.tsx`; data from `src/features/portal/account.ts` | |
| Default groups for the five permissions | `edupilot_seed_school` in a **new** migration (copy `drizzle/0027_s12_rls.sql`) | Existing schools: the Permissions matrix |
