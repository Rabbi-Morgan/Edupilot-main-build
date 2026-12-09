# S8 — where to edit

| I want to change… | Edit this | Notes |
|---|---|---|
| How a card's numbers are worked out (average, CA total, class average, highest, chart bars) | `src/features/reports/card-calc.ts` | Plain functions, tested in `tests/s8-reports.test.ts` |
| Order of subjects on a card | `card-calc.ts` → `cardOrder` | Grouped first, then own rows, then grade only; by name inside |
| What a card loads (school, term, attendance, comments, signatures) | `src/features/reports/cards.ts` → `getClassCards` | Attendance range: `attendanceRange` |
| Who may see which class's cards | `src/features/reports/access.ts` → `seesEveryClass`, `visibleArms` | Permission `reports.print`; class teachers via `teachingOf` |
| Which term is shown, "Next term begins" | `access.ts` → `reportTerm`, `nextTermOpens` | |
| Layout names, the per-level setting, subject groups / grade only | `src/features/reports/layouts.ts` | Form: `ui/ReportSettingsForm.tsx` on `/results/schemes/[level]` |
| The Classic and With-comments card | `src/features/reports/ui/ClassicCard.tsx` | |
| The Landscape card (both pages) | `ui/LandscapeCard.tsx`; chart in `ui/ScoreChart.tsx` | Group remark: `groupRemark` |
| The Early years card | `ui/EarlyYearsCard.tsx` | Rubric key from School setup → Grading |
| Header, photo, preview strip, signatures, grade key | `ui/CardParts.tsx` | |
| Sizes, spacing, colours, print rules | `ui/report-card.module.css` | Millimetres; `@page` rules; tokens only |
| Grade chip colours | `src/features/results/ui/grade-tone.ts` | Shared with the S7 score sheet |
| Head of School name | School setup → School profile (`src/features/setup/profile.ts`, `ui/ProfileForm.tsx`) | Column `school_profiles.head_name` |
| Pages | `src/app/(app)/results/reports/` (list, class) and `src/app/print/report-cards/page.tsx` | The print page is outside the menu layout |
| Default groups for "Print report cards" | `edupilot_seed_school` in a **new** migration (copy `drizzle/0018_s8_rls.sql`) | Existing schools: the Permissions matrix |
| Menu link | `src/app/(app)/layout.tsx` → Results group, "Report cards" | |
