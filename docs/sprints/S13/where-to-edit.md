# S13 — where to edit

| I want to change… | Edit this | Notes |
|---|---|---|
| Which role's tiles a person gets | `src/features/dashboard/rules.ts` → `homeKind()` | Order: Director, Accountant, Administrator, Administration, teachers |
| Tile labels, numbers and notes, the top button | `src/features/dashboard/home.ts` → `getHome()` | One block per role |
| "Needs your attention" and "Approval queue" rows | `home.ts` → `attentionItems()`, `queueRows()` | Data from `waiting.ts` |
| Greeting, date format, percentages, message chip | `rules.ts` | Pure functions, tested |
| Attendance, gate and absentee numbers | `src/features/dashboard/school-day.ts` | Reuses `attendanceDay()` and `absenceStatuses()` |
| Fee tiles, payments waiting, term revenue | `src/features/dashboard/money.ts` | Reuses `getFeesOverview()` |
| A teacher's register, sheets and comments | `src/features/dashboard/teaching.ts` | Own classes and subjects only |
| Card and table layout | `src/features/dashboard/ui/HomeCards.tsx`, `HomeTables.tsx`, `home.module.css` | Colours from tokens.css |
| Page order of sections; parent and gate redirects | `src/app/(app)/page.tsx` | |
| Home in the menu and the phone tab bar | `src/app/(app)/layout.tsx` → `sidebarFor()`, `bottomNavFor()` | |
