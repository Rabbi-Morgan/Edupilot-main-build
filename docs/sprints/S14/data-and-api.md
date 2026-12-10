# S14 — data and API

## Tenant tables
All carry `school_id`, the RLS policy copied from school_notes and grants to `edupilot_app`
(`drizzle/0032_s14_promotion.sql`, `drizzle/0033_s14_promotion_rls.sql`).

| Table | Purpose |
|---|---|
| promotion_rules | One row per school and level: pass mark, required subject ids, who saved it and when |
| promotion_steps | One row per class: the class it moves to, or `graduates` |
| promotion_runs | One per school and session: next session, status (draft, applied, locked), who proposed, applied and locked, and when |
| promotion_pupils | One per run and pupil: arm they came from, yearly average, terms used, required subjects below the pass mark, suggestion (promote, repeat, decide), the Director's decision and reason, arm for next session; after apply: the outcome, old status and old subjects (for undo) |
| promotion_arm_reviews | One per run and arm: who confirmed the class and when (cleared when the proposal is updated) |

`pupils.status` can now also be `graduated`.

## Permissions (seeded in 0033)
| Permission | Groups |
|---|---|
| promotion.view | Administrator, Director, Administration, Management |
| promotion.manage (make the proposal, arms, confirm a class) | Administrator, Director, Administration |
| promotion.decide (change an outcome, apply, undo, lock) | Director |
| Rules and "moves to" use the existing `school.manage` | |

## Audit actions
`promotion.rule_changed`, `promotion.step_changed`, `promotion.proposed`,
`promotion.outcome_changed` (old and new outcome, reason), `promotion.arm_changed`,
`promotion.class_confirmed`, `promotion.applied`, `promotion.undone`, `promotion.locked`.

## Pages
| Path | Who can open it | Purpose |
|---|---|---|
| /promotion | promotion.view | Promotion run. Figma A10.d1 |
| /promotion/review, /promotion/review/[armId] | promotion.view | Class review (the first goes to the first class not yet reviewed). Figma A10.d2 |
| /promotion/rules | promotion.view (editing: school.manage) | Pass mark, required subjects, where each class moves to |
| /promotion/history | promotion.view | Applied promotions |

## Server actions (`src/features/promotion/actions.ts`)
| Action | Permission | Audit |
|---|---|---|
| proposalAction | promotion.manage | promotion.proposed |
| outcomeAction | promotion.decide | promotion.outcome_changed |
| nextArmAction, confirmClassAction | promotion.manage | promotion.arm_changed, promotion.class_confirmed |
| applyAction, undoAction, lockAction | promotion.decide | promotion.applied, .undone, .locked |
| levelRuleAction, stepAction | school.manage | promotion.rule_changed, promotion.step_changed |
