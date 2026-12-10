# S14 Promotion and session rollover: owner's answers

Status: built on 2026-12-10 (see summary.md). S14 was paused while S15 and S16 were built;
these answers are what it was built to.

## Owner's answers (asked 2026-12-09)
- Pass mark and required subjects: **per level** (Early years, Primary, Junior, Senior).
- Terms counted in the yearly average: **approved terms only**. With 2 approved terms the
  average is over those 2, and the screen says so.
- Suggested repeat: yearly average **below the pass mark, or below it in any required
  subject**. The Director can change any outcome, with a reason (audited).
- Undo: allowed **until the Director locks it**; also locked once the new session's first term opens.

## Notes from reading (for whoever builds it)
- Figma A10 (page 2051:74): A10.d1 Promotion run 2054:74, A10.d2 Class review 2054:300, phone
  frames 2054:507 and 2054:593. Sidebar shows Promotion run, Class review, Rules, History.
- Sessions and terms already exist (`src/features/setup/terms.ts` → `createSession`).
- `subject_results.class_arm_id` keeps the arm a result was entered in, so old results survive
  a class move. `pupils.class_arm_id` is the current class; pupil status is active or withdrawn.
- Reuse `src/features/results/calc.ts` (`averageOf`, `totalOf`) and `termScheme()`.
