# S3 — acceptance steps

Run these in PowerShell from the project folder. Expected results are under each step.

1. **All automated checks.** `npm run check`
   → Lint and type-check print no errors; every Vitest file passes. The S3 files are
   `s3-tenant-isolation` (all 7 new tables, cross-school ids, the same phone in two schools)
   and `s3-people` (a Class teacher is refused all 17 pupil/staff/assignment changes on the
   server; a Parent cannot see pupils; School IDs; families and guardians; a 351-row import
   with one bad row; duplicates; staff; assignments; audit records). The tests use the remote
   dev database and take 15–25 minutes; a run that fails with `Test timed out in 60000ms`,
   `CONNECTION_CLOSED` or `ENOTFOUND` is the network: run that file again.

2. **Start the app.** `npm run dev` → applies migrations 0007 and 0008 the first time.

3. **Set up a class.** School setup → Classes and subjects: add `Primary 4` (Primary, arms
   `A, B`) and the subject Mathematics for Primary.

4. **Import 350 pupils.** Pupils and families → Pupils → **Import pupils** → Download template.
   Fill in 350 pupils for Primary 4 A/B (three of them with the same guardian phone), plus one
   row with class `Primary 9`. Save as CSV, upload, **Check rows**.
   → "Read 351 rows", **350 Ready**, **1 Need fixing**: row number, name and "Class not found:
   Primary 9". Nothing is saved yet. **Download rows to fix** gives that row with a "problem"
   column. Press **Import 350 ready rows**.
   → "Imported 350 pupils"; the bad row is listed again as not imported. The Audit log shows
   "Imported 350 pupils from <file>".

5. **One family, one QR.** Families and QR → search the shared surname.
   → One family card with the three children and one QR code.

6. **Add a pupil with a photo.** Pupils → **Add pupil**. Choose a photo (it is cropped square),
   fill the details, and use the same guardian phone as step 5. The School ID box shows the
   next ID (e.g. WIS/2026/0763) before you save.
   → The profile opens with that ID, the photo, Mathematics ticked, the guardian, the
   siblings, the pupil's QR and the family QR ("One card for 4 children").

7. **School ID rules.** An imported row with its own ID (e.g. WIS/2022/0412) keeps it, and new
   numbers continue after the highest one.

8. **Staff.** Staff → **Add staff**: a Teaching member of staff. → Counts at the top go up.

9. **Teacher assignments.** School setup → Teacher assignments.
   → "2 subjects have no teacher". **Assign** on Mathematics · Primary 4A, keep the ticks,
   **Assign subject** → the warning drops to 1 subject; the teacher row shows Assigned.

10. **Classes page.** Classes and subjects → Primary 4 shows its pupil count and class teacher.
    Removing arm A in Edit is refused: "Arm A still has pupils".

11. **Server checks.** Sign in as someone who is only a Class Teacher.
    → Pupils are listed (view) but Add pupil, Import and Staff are not offered, and opening
    `/pupils/new` or `/staff` directly says "You do not have access to that page". In the
    Permissions matrix, "Manage staff records" is ticked for Administrator, Director and
    Administration.

12. **Phone.** Narrow the window below 768 px. → Pupils, families and staff show as cards;
    the bottom bar has Pupils.
