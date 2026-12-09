# S7 — acceptance steps

Run these in PowerShell from the project folder. The expected results are under each step.
Scores are entered for the **open term**, so make sure a term is open in School setup → Terms
and sessions.

1. **All automated checks.** `npm run check`
   - Lint and type-check print no errors, and every Vitest file passes.
   - The S7 file is `s7-results`. It covers:
     - every results action refused on the server for the wrong groups;
     - each teacher sees only their own sheets;
     - mark limits and half marks;
     - the 5-pupil hand calculation (average 61.5);
     - the full flow: submit, approve (approver named), reopen with a reason, resubmit,
       re-approve, an Administrator edit clearing the approval, and approve again;
     - the audit log and the history order;
     - comments, early-years rubric, schemes (the term keeps its copy);
     - tenant isolation for the seven new tables.
   - **On this computer Vitest is blocked** by Windows Application Control (rolldown's native
     file). Run it where that file is allowed.
   - The tests are slow on the remote dev database. If a run fails with `Test timed out` or
     `CONNECTION_CLOSED`, run that file again.

2. **Start the app.** `npm run dev`. This applies migrations 0015 and 0016 the first time.
   The menu has a **Results** group: Score entry, Approval, Report schemes.

3. **Set up staff.**
   - Make sure one staff account is in **Subject Teacher** and assigned a subject in a class
     arm (School setup → Assignments).
   - Make sure one is in **Class Teacher** of that arm, and one is in **Director** or
     **Management**.

4. **Report schemes** (Administrator): Results → Report schemes.
   - Primary shows CA 1 20 · CA 2 20 · Exam 60.
   - Change a max so the total is 90 and save. You see "The components must add up to 100
     marks. They add up to 90." What you typed stays.
   - Early years opens School setup → Grading.

5. **Score entry as the subject teacher.**
   - Results → Score entry lists only their class and subject. Open it.
   - Type the five sample pupils' marks from `summary.md`. The totals, grades and average
     (61.5) update as you type.
   - **Save draft**.
   - Leave one mark empty and press **Submit for approval**. You see "… is missing a mark",
     and your marks stay.
   - Fill it and submit. The sheet shows "Submitted" and is read-only.

6. **As the class teacher.**
   - The list shows every subject of their arm and a Class comment row.
   - Submit the other subjects.
   - Write class comments.

7. **Approve as the Director.**
   - Results → Approval shows the arm "n of n", its average and "Ready to approve".
   - Open it and press **Approve**. You see "Approved by <name> · <date, time>".

8. **Reopen.**
   - Press Reopen with an empty reason. You see "Enter the reason for reopening…".
   - Type a reason and press Reopen. You see "Class reopened. Every subject is back with its
     teacher."
   - The history shows the reason.
   - The teacher can edit again.

9. **Edit and re-approve.**
   - The teacher changes a mark and submits. The Director approves again.
   - As the Administrator, change one mark on the approved sheet. The class goes back to
     "Ready to approve", and the history says "changed after approval; approval cleared".
   - Approve again.

10. **Head of School comment.** On the class page, open **Head of School comment**, write one
    and save. The class stays approved.

11. **Audit log** (Access → Audit log). You see, with old and new values:
    - `scores.saved`, `scores.submitted`;
    - `results.approved`, `results.reopened` (with the reason), `results.approval_cleared`;
    - `class_comments.saved`, `head_comments.saved`, `scheme.saved`.

Done in the browser on 9 Dec 2026, in a temporary qa-demo school that was deleted
afterwards: steps 5–8 (the subject teacher, the class teacher, missing-mark refusal, approve
and reopen), plus the early-years sheet in the class teacher's list.
