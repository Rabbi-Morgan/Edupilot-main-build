# S2 — where to edit

| I want to change… | Edit this | Notes |
|---|---|---|
| School profile fields, labels, layout | `src/features/setup/ui/ProfileForm.tsx` | Rules (required, email, bank) in `src/features/setup/profile.ts` → `validate` |
| Logo rules (size, file types) | `src/features/setup/profile.ts` → `LOGO_MAX_BYTES`, `detectLogoType` | The upload box is `ui/LogoUpload.tsx`; the server route is `src/app/school/logo/route.ts` |
| Theme colours | `src/styles/tokens.css` → `[data-theme="teal"]`, `[data-theme="rose"]` | Add a theme: a new block there **and** a new entry in `src/features/setup/themes.ts` |
| Where the theme is applied | `src/app/(app)/layout.tsx` → `theme={branding.theme}` on AppShell | |
| The term chip in the top bar | `src/features/setup/terms.ts` → `getCurrentTerm`; drawn by `src/components/AppShell/TopBar.tsx` | |
| Term names, week counting | `src/features/setup/terms.ts` → `TERM_NAMES`, `termWeeks` | |
| Term rules (order, overlap, one open) | `src/features/setup/terms.ts` → `createSession`, `updateTermDates`, `openTerm`, `closeTerm` | The "one open term" rule is also a database index (`terms_one_open_per_school`) |
| Terms page layout | `src/app/(app)/setup/terms/page.tsx`, `src/features/setup/ui/TermActions.tsx`, `NewSession.tsx` | |
| Levels (Early years, Primary, …) | `src/features/setup/levels.ts` → `LEVELS` | Order there is the order on screen |
| Class rules, arm parsing | `src/features/setup/classes.ts` | "5A" labels: `armLabel` in `src/app/(app)/setup/classes/page.tsx` |
| Add/Edit class form | `src/features/setup/ui/ClassForm.tsx` | |
| Subjects card | `src/features/setup/ui/Subjects.tsx` | |
| Grade band rules | `src/features/setup/grading.ts` → `checkBands` | Editors: `ui/GradeBands.tsx`, `ui/RubricLevels.tsx` |
| Default bands / rubric for **new** schools | `edupilot_seed_school` in a **new** migration (copy from `drizzle/0005_s2_rls.sql`) | Never edit a migration that has run. Existing schools: use the Grading page |
| Notification types and their wording | `src/features/setup/notification-types.ts` → `NOTIFICATION_TYPES` | A new type starts switched on everywhere |
| Ask "is this message on?" (S10) | `isNotificationEnabled(schoolId, type)` in `src/features/setup/notifications.ts` | |
| Who may open/change setup | `requirePermission("school.manage")` at the top of each page; `assertCan(actor, "school.manage")` in each service | Matrix label in `src/features/permissions/catalogue.ts` |
| School setup menu links and tabs | `src/app/(app)/layout.tsx` → `SETUP_LINK`; `src/features/setup/ui/SetupHeader.tsx` → `TABS` | |
| Shared look of the setup pages | `src/features/setup/ui/setup.module.css` | |
| "Last changed by …" line | `src/features/setup/last-change.ts`, `ui/LastChange.tsx` | Reads the audit log by record type |
| Largest upload a form may send | `next.config.ts` → `serverActions.bodySizeLimit` | |
