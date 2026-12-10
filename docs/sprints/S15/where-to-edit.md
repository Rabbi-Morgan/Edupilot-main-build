# S15 — where to edit

| I want to change… | Edit this | Notes |
|---|---|---|
| What makes a question valid (options, answer letters, types, levels) | `src/features/practice/rules.ts` → `checkQuestion()` | Used by the form and the import; tested |
| How answers are marked (fill-in matching) | `rules.ts` → `isRight()`, `normaliseTyped()` | |
| Maths syntax (`$…$`) | `src/features/practice/math.ts` | KaTeX; `MathText` shows it |
| Import columns, template rows, duplicate rule | `src/features/practice/import.ts` | `checkRows()` needs no database |
| Question bank list, stats, edit, status, diagram | `src/features/practice/bank.ts` | |
| Exam formats and passages | `src/features/practice/catalogue.ts` | Starter formats in `drizzle/0029_s15_practice_rls.sql` |
| Practice mode (which question next, progress, flags) | `src/features/practice/learn.ts` | Unanswered first, then oldest answer |
| Sign-up, sign-in, lock, reset, sessions | `src/features/practice/accounts.ts`, `password.ts`, `session.ts` | Own cookie `edupilot_practice` |
| Parent's "Practice" button, school link | `src/features/practice/school-link.ts`, `ui/PracticeButton.tsx` | Link lasts `LINK_MINUTES` (5) |
| Server actions | `src/features/practice/actions.ts` | |
| Learner pages | `src/app/practice/page.tsx`, `learn/page.tsx`; `ui/LearnerShell.tsx`, `ui/QuestionCard.tsx` | Figma Q02, Q03 |
| Practice team pages and menu | `src/app/practice/team/` (`layout.tsx` has the menu) | Figma Q07–Q09, Q12 |
| Sign-in page words | `src/features/practice/ui/brand.ts`, `ui/AccountForms.tsx` | Reuses the school `AuthLayout` |
| Styles | `src/features/practice/ui/practice.module.css` | Colours from tokens.css |
