# S14 — where to edit

| I want to change… | Edit this | Notes |
|---|---|---|
| Yearly average, when to suggest repeat, "Based on N of 3 terms", default arm, when undo is allowed | `src/features/promotion/rules.ts` | Pure functions; tested |
| Which session is promoted, the next session, arm and "moves to" lookups | `src/features/promotion/shared.ts` | |
| Pass mark and required subjects per level; where each class moves to | `src/features/promotion/settings.ts` | Needs `school.manage` |
| Making or updating the proposal (approved terms, what is kept on update) | `src/features/promotion/proposal.ts` | |
| Overview numbers, class review rows, changing an outcome or arm, confirming a class | `src/features/promotion/review.ts` | Outcome: Director only, with a reason |
| Applying, undoing and locking | `src/features/promotion/apply.ts` | Bulk statements; one transaction |
| History page data | `src/features/promotion/history.ts` | |
| Server actions | `src/features/promotion/actions.ts` | |
| Pages | `src/app/(app)/promotion/` (run, `review/[armId]`, `rules`, `history`) | Figma A10.d1, A10.d2 |
| Menu links | `src/app/(app)/layout.tsx` (`promotionLinks`) | |
| Who may do what | `src/features/permissions/catalogue.ts`, `drizzle/0033_s14_promotion_rls.sql` | `promotion.view`, `.manage`, `.decide` |
| "Graduated" pupils left out of lists | `src/features/pupils/families.ts`, `setup/classes.ts`, `transport/assignments.ts` | They filter `status = 'active'` |
| Styles | `src/features/promotion/ui/promotion.module.css` | Colours from tokens.css |
