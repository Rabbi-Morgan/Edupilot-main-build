# S8 — acceptance steps

Run these in PowerShell from the project folder. The expected results are under each step.

1. **All automated checks.** `npm run check`
   - Lint and type-check print no errors, and every Vitest file passes.
   - The S8 file is `s8-reports`. It covers:
     - the Figma A07.3c card's numbers (every total, Literacy 89.3, Numeracy 82.2, 87.4% B);
     - permissions refused on the server for the wrong groups, and allowed for the right ones;
     - the preview before approval and the approver after it;
     - attendance with a half day (1.5);
     - the early years card;
     - layouts per level, with the audit record;
     - tenant isolation for `report_layouts`.
   - **On this computer Vitest is blocked** by Windows Application Control. GitHub CI runs it
     on every push.

2. **Start the app.** `npm run dev`. This applies migrations 0017 and 0018 the first time.
   Results now has **Report cards**.

3. **Head of School name.** School setup → School profile: type the Head's name and save.

4. **Approved class** (use an S7 class whose results are approved). Results → Report cards:
   - the class shows **Approved** and **Ready**;
   - **Print class** opens every card, one per page.
   - Check one card:
     - name, admission no., class, class size;
     - days present with halves;
     - next term's first day;
     - each subject's CA, exam, total and grade;
     - total score, average and overall grade;
     - both comments;
     - the class teacher's and the Head's names;
     - "Approved by …".

5. **Hand check.** For one pupil, add up CA + Exam per subject and average the subject totals.
   The card's numbers are the same.

6. **Print.** Press **Print or save as PDF**, and choose Save as PDF in Chrome or Edge.
   - Each card is one A4 page; landscape cards are two landscape pages.
   - The colours print.
   - No toolbar is printed.

7. **Layouts.** Results → Report schemes → Primary → **Report card**:
   - Choose **Landscape**.
   - Type `Literacy` beside the literacy subjects.
   - Tick **Grade only** for subjects like Yoruba, then save.
   - Reopen the card: it has two landscape pages, with grouped rows, one remark per group and
     an "Other" block with grades only.
   - Page 2 has the chart with one pair of bars per group, plus the grade key, comments,
     signatures and next term.
   - Then try **With subject teacher comments**: the Remark column shows each teacher's
     comment.

8. **Early years.** A nursery class's card shows a dot under the rubric level and a comment for
   every area, with no scores or grades.

9. **Preview.** For a class not yet approved:
   - the list shows **Not approved**, **Preview only**;
   - the class page says "Preview only";
   - a pupil's card has the yellow "Preview" strip;
   - the print-class address says the results are not approved yet.

10. **Permissions.**
    - A class teacher sees only their own classes.
    - A subject teacher sees no classes.
    - A parent is sent to "No access".

11. **Audit log.** `report_layout.saved` shows the old and new layout and groups.

Done in the browser on 9 Dec 2026, in a temporary qa-demo school that was deleted afterwards.
It used Figma's Chidinma marks, two classmates, 14 subjects and Wakefield's workbook bands.
- Steps 4 and 7 to 9 were checked.
- Classic: 1048.5 of 1200, 87.4%, B, "4.5 of 63".
- Landscape: Literacy 89.3, Numeracy 82.2.
- The early years card was checked.
- Primary 5A showed the preview strip and the refusal to print the class.
