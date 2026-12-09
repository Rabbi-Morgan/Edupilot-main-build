# S11 — where to edit

| I want to change… | Edit this | Notes |
|---|---|---|
| Which children a parent sees | `src/features/portal/children.ts` → `childrenOf()` | Guardian email = the signed-in email, active pupils only |
| Who counts as "parent only" (parent menu, /parent home) | `children.ts` → `isParentOnly()` | Staff who are also parents keep the staff menu plus "My children" |
| When a parent account is made | `src/features/auth/sign-in.ts` → `ensureParentAccounts()` | Runs on every sign-in request |
| The Sign in button page | `src/app/auth/link/page.tsx`; action `signInWithLinkAction` in `src/features/auth/actions.ts` | |
| Home tiles, attendance %, balance | `src/features/portal/summary.ts` | Page `src/app/(app)/parent/page.tsx` |
| Results, attendance, fees, notices pages | `src/features/portal/pages.ts`; pages under `src/app/(app)/parent/` | |
| Bank reference, receipts, photo, contact change | `src/features/portal/account.ts` | |
| Bottom tabs and parent menu | `src/app/(app)/layout.tsx` → `PARENT_TABS`, `PARENT_NAV` | |
| Bus route text (S12 replaces it) | `src/app/(app)/parent/more/page.tsx` | |
| Result link rules: 5 attempts, 28 days, 30-minute pass, WhatsApp text | `src/features/result-links/rules.ts` | |
| Creating, revoking, unlocking, re-issuing, sharing links | `src/features/result-links/links.ts` | Pages `src/app/(app)/results/links/` |
| What a parent sees at /r/<token> | `src/features/result-links/viewer.ts`; page `src/app/r/[token]/page.tsx` | CROSS-SCHOOL lookup by token hash |
| Greeting name ("Mrs Okafor") | `src/lib/names.ts` | |
| Default groups for the three new permissions | `edupilot_seed_school` in a **new** migration (copy `drizzle/0025_s11_rls.sql`) | Existing schools: the Permissions matrix |
