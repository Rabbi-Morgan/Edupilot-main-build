# S15 — acceptance steps

1. **All automated checks.** `npm run check`
   - `s15-practice` covers the plan's acceptance:
     - a 200-question file with 5 invalid rows: 195 imported In review, the 5 errors reported
       with their row numbers;
     - a parent's link lands the pupil in Practice signed in, works once and expires after 5
       minutes.
   - It also covers:
     - the question rules and maths check, and that editor-only services refuse learners;
     - the password lock, and a reset link that works once;
     - feedback only after answering, and flags;
     - only a parent can open Practice, and only for their own child;
     - a paused school stops links, and the school app's role cannot read practice tables.
   - Vitest is blocked on this computer by Windows Application Control; GitHub CI runs it.

2. **Migrate and start.** `npm run dev` (applies 0028 and 0029).

3. **Make an editor.** `npm run practice:editor -- you@example.com "Your Name"`, open the printed
   link and choose a password. You land on the question bank.

4. **Import.** Question import → Download template → add rows in Excel → Save as CSV UTF-8 →
   Check rows. Broken rows show their row number and problem; Import adds the rest In review.

5. **Review.** Open a question: the preview shows the maths; press Make live.

6. **Connect a school.** School link → Connect school.

7. **Parent.** Sign in to the school app as a parent → Home → "Practice" on a child. You land
   in Practice as the child. Choose an exam, open a subject, answer: the right answer and the
   explanation show at once.

8. **Outside pupil.** Sign out of Practice → Create a free account → practise.
