# S4 — where to edit

| I want to change… | Edit this | Notes |
|---|---|---|
| Application fields and their rules | `src/features/admissions/input.ts` → `ApplicationInput`, `cleanApplication`, `applicationFromForm` | Fields on screen: `ui/ApplicationFields.tsx` (shared by the office and public forms) |
| Statuses, their labels and chip colours | `src/features/admissions/statuses.ts` | Stored in `applications.status`; a new status also needs the board columns in `src/app/(app)/admissions/page.tsx` |
| Reference format (APP-2026-0001) | `src/features/admissions/reference.ts` | The lock stops two saves getting one number |
| What Admit does (pupil, family, subjects) | `src/features/admissions/applications.ts` → `admitApplication` | Pupil creation itself is `insertPupil` in `src/features/pupils/pupils.ts` (same as Add pupil) |
| Duplicate-child rule on Admit | `applications.ts` → `samePupilAs` | Same first name, last name and date of birth, ignoring capitals |
| Schedule test, assessment, decline, reopen | `applications.ts` → `scheduleTest`, `saveAssessment`, `declineApplication`, `reopenApplication` | Windows: `ui/ApplicationActions.tsx`, `ui/AssessmentForm.tsx` |
| Pipeline page: columns, 25 per column, search | `src/app/(app)/admissions/page.tsx`; queries `listApplications` | Styles `ui/admissions.module.css` |
| Application page layout | `src/app/(app)/admissions/[id]/page.tsx` | |
| Public form page and its look | `src/app/apply/[slug]/page.tsx`, `ui/PublicApplicationForm.tsx`, `ui/PublicLayout.tsx` | Thank-you page `src/app/apply/[slug]/done/page.tsx`; logo `src/app/apply/[slug]/logo/route.ts` |
| Spam limits on the public form | `src/features/admissions/public.ts` → `PER_PHONE_PER_DAY`, `PER_SCHOOL_PER_HOUR` | Hidden field is named `website` in `PublicApplicationForm.tsx` |
| Online form on/off and welcome text | `src/features/admissions/settings.ts`; screen `ui/AdmissionSettingsForm.tsx`, page `src/app/(app)/setup/admissions/page.tsx` | Stored on `school_profiles` (`applications_open`, `applications_intro`) |
| Who may do what | Pages: `requirePermission(...)`; services: `assertCan(...)` | `admissions.view` (see), `admissions.manage` (change; Admit also needs `pupils.edit`), `school.manage` (the online form switch) |
| Default groups for the two admissions rows | `edupilot_seed_school` in a **new** migration (copy `drizzle/0010_s4_rls.sql`) | Existing schools: the Permissions matrix |
| Menu links | `src/app/(app)/layout.tsx` | Setup tab: `src/features/setup/ui/SetupHeader.tsx` → `TABS` |
| Date wording on the cards | `src/features/admissions/format.ts` | |
