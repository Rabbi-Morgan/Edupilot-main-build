# S7 — where to edit

| I want to change… | Edit this | Notes |
|---|---|---|
| Default components per level | `src/features/results/schemes.ts` → `DEFAULT_COMPONENTS` | Used until a school saves its own scheme |
| Scheme rules (number of components, 100 total) and messages | `schemes.ts` → `checkComponents`, `saveScheme` | Grade bands reuse `checkBands` from `src/features/setup/grading.ts` |
| How a total, grade or average is worked out | `src/features/results/calc.ts` | Grades use the whole-number part (69.5 → B); S8 must use the same file |
| Which marks are allowed (half marks) | `calc.ts` → `isMark` | |
| Who sees and edits which sheet | `src/features/results/access.ts` → `canEditSheet`, `assertSheetAccess`, `teachingOf` | Class teacher = `arm_class_teachers`; subject teacher = `subject_teachers` |
| What submit checks and the sheet messages | `src/features/results/sheets.ts` → `saveSheet` | Locked-sheet messages are at the top of the function |
| Approve, approve all, reopen | `src/features/results/approval.ts` | History rows: `addHistory` in `state.ts` |
| What happens when an approved class is changed | `src/features/results/state.ts` → `clearApprovalAfterEdit` | Head of School comments do not call it |
| Class teacher and Head of School comments | `src/features/results/comments.ts` | 500 characters each |
| Score sheet screen (live totals) | `src/features/results/ui/SheetForm.tsx` | Field names must match `sheetRows` in `actions.ts` |
| Approval buttons and reopen form | `src/features/results/ui/ApprovalForms.tsx` | |
| Status chip colours and labels | `src/features/results/ui/status.ts` | Tokens only |
| Pages | `src/app/(app)/results/…` | `page.tsx` list, `entry/`, `class-comment/`, `approval/`, `schemes/` |
| Who may do what | Pages: `requireAnyPermission(...)` / `requirePermission(...)`; services: `assertCan(...)` | `scores.enter`, `results.approve`, `results.edit_any`, `school.manage` |
| Default groups for these permissions | `edupilot_seed_school` in a **new** migration (copy `drizzle/0016_s7_rls.sql`) | Existing schools: the Permissions matrix |
| Menu links and bottom bar | `src/app/(app)/layout.tsx` → Results group | |
