# S22 — acceptance steps

Plan's acceptance: the three layouts and the early years card render for sample pupils; no rank
appears. (Owner: the S8 cards stand; no Excel comparison.) Plus the signatures.

1. **Automated checks.** `npm run check`. `tests/s8-reports.test.ts` (layouts, early years, no
   ranking, halves) and `tests/s22-signatures.test.ts` (who signs, saving, frozen at approval,
   later change, reopen, isolation).

2. **Signatures.** As the class teacher: Results → My signature → draw → Save signature. As the
   Director: the same. Approve the class. Print a card: both signatures sit on the lines.

3. **Later change.** Change the class teacher's signature: the approved card keeps the old one.
   Reopen the class: the card shows names only. Approve again: the new signature prints.

4. **Layouts.** Results → Report schemes → a level → Report card: Classic, With subject teacher
   comments, Landscape; Nursery prints the early years card. No position or rank anywhere.
