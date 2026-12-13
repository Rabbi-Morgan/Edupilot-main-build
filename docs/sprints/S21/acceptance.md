# S21 — acceptance steps

Plan's acceptance: upload a 6 MB photo and see it rejected; print a card and scan its QR at the
gate scanner; change the design and see all cards change.

1. **Automated checks.** `npm run check`. `tests/s21-id-cards.test.ts` covers who may print, the
   print log, the pupil card at the gate, a lost card refused, the design change, the ID cards
   switch, bulk photos by file name, the oversized photo, and tenant isolation for id_cards.

2. **6 MB photo.** Pupils → a pupil → Edit → Choose file: a 6 MB photo shows "Choose a photo up
   to 5 MB." Under Import pupils → Pupil photos, the same file is listed "Larger than 5 MB."

3. **Print and scan.** Pupils and families → ID cards → pick a class → Print on a pupil. The print
   sheet shows the card at real size; Print or save as PDF. Open /gate and scan (or type) the QR:
   only that pupil comes up. Report lost, then scan the old card: "reported lost".

4. **Design.** Pick Option B: Bold → Save design. "In use" moves; Print class shows every card in
   the Bold design.

5. **Logo.** Setup → School profile → upload a logo: it shows on the top bar, report cards and
   the ID cards.

6. **Switch off.** Platform Console → the school → Feature switches → ID cards off: the menu item
   is gone and /pupils/id-cards shows No access.
