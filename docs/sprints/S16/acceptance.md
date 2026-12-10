# S16 — acceptance steps

1. **All automated checks.** `npm run check`
   - `s16-mocks` covers the plan's acceptance:
     - timer expiry auto-submits (on the next visit, on a late save, and from the tick);
     - a reused code is rejected;
     - a mock result appears for the parent and in the teacher view.
   - It also covers: code rules and paper drawing; editor-only services; codes stored only as
     a hash; expired and withdrawn codes; shuffled order, one attempt per mock, no answers sent
     to the page; marking in the order the pupil saw; tab leaves; class and subject teacher
     visibility; tenant isolation of `mock_results`.
   - Vitest is blocked on this computer by Windows Application Control; GitHub CI runs it.

2. **Migrate and start.** `npm run dev` (applies 0030 and 0031).

3. **Questions and a mock.** As a Practice editor (`npm run practice:editor`), make at least 5
   questions live for one exam and subject. Mock exams → Build a mock → Make live.

4. **Codes.** Codes and batches → New batch for your school (or a Practice pack) → Create.
   The CSV of codes downloads once.

5. **Redeem.** As a pupil (sign up, or the parent's Practice button), Redeem code → enter a
   code → "Code accepted". Enter it again → "You already used this code".

6. **Sit it.** Mock exams → Start. Refresh: the time does not reset. Switch tabs: a warning.
   Let the time run out: the page submits itself and shows the result and review.

7. **School view.** For a linked pupil: the parent's Results page lists the mock; a class
   teacher, subject teacher or Director sees it on Results → Practice results.
