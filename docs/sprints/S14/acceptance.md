# S14 — acceptance steps

1. **All automated checks.** `npm run check`
   - `s14-promotion` covers the plan's acceptance:
     - a proposal from 3 complete terms and from 2 approved terms (an unapproved third term is
       left out) both compute correctly;
     - applying moves pupils and keeps history (results keep their arm; the run keeps where
       each pupil came from).
   - It also covers: the sums; a required subject below the pass mark; "Needs decision";
     rules per level; Director-only outcome changes with a reason; arm reshuffle; confirm a
     class; apply refused before the third term closes and without a next session; a new
     level's subjects; graduates; undo; lock; a permission test per action; tenant isolation.
   - Vitest is blocked on this computer by Windows Application Control; GitHub CI runs it.

2. **Migrate and start.** `npm run dev` (applies 0032 and 0033).

3. **Rules.** Promotion → Rules: set the pass mark and required subjects for a level, and for
   each class the class it moves to (the last class: "Graduate").

4. **Proposal.** Promotion → Promotion run → Make proposal. Before the third term closes it is
   marked "Preview only". Check a class with Review: averages, "All 3 terms" or "Based on 2 of
   3 terms", and the reason for each suggested repeat.

5. **Change and reshuffle.** As the Director, Change → pick an outcome and give a reason. Pick a
   different arm for a pupil. Confirm this class.

6. **Next session.** On the Promotion run page, New session (if there is none yet). Close the
   third term (Setup → Terms and sessions).

7. **Apply.** Confirm all classes. Pupils show their new classes; the last class shows
   "Graduated". Promotion → History lists the run. Old report cards still show the old class.

8. **Undo and lock.** Undo promotion: every pupil is back. Confirm again, then Lock promotion:
   Undo is gone.
