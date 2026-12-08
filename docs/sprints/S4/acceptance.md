# S4 — acceptance steps

Run these in PowerShell from the project folder. Expected results are under each step.

1. **All automated checks.** `npm run check`
   → Lint and type-check print no errors; every Vitest file passes. The S4 file is
   `s4-admissions`: a Class teacher and the Director are refused all 7 changes on the server,
   the Director can see the pipeline, the Registrar cannot switch the online form; references;
   input rules; schedule, assessment, admit, decline, reopen and their audit records; a sibling
   joins the family; a duplicate child is refused; the online form (off, unknown link, hidden
   field, phone limit); tenant isolation; and the acceptance path. The tests use the remote dev
   database and are slow; a run that fails with `Test timed out`, `CONNECTION_CLOSED` or
   `ENOTFOUND` is the network: run that file again.

2. **Start the app.** `npm run dev` → applies migrations 0009 and 0010 the first time.

3. **Switch the online form on.** School setup → **Online applications**: tick "Take online
   applications", add a line for the top of the form, Save. Copy the link (e.g. `http://localhost:3000/apply/wakefield`).
   → The audit log shows "Turned on the online application form".

4. **Apply online.** Open the link in a private window (not signed in).
   → The page shows the school's name, logo and colour. Fill in a child for a class you have,
   with a guardian phone **not** used by any pupil, and **Send application**.
   → "Application received" with a reference such as APP-2026-0001.

5. **See it in the pipeline.** Admissions → Pipeline.
   → The card is in **Received**, marked "online". The Received chip count went up by one.

6. **Schedule the test.** Open the card → **Schedule test**, pick a date and time.
   → The card moves to **Test scheduled**. Type a test result and notes, Save.

7. **Admit.** **Admit** → choose the arm and admission date → Admit.
   → The page shows "Admitted as WIS/2026/0xxx" with a link to the pupil. Pupils → search the child's name:
   the profile shows the same name, date of birth, gender, address, class arm, the guardian
   with phone and email, a new family with its QR code, and the level's subjects. Nothing was
   typed again.

8. **Registrar entry, sibling and duplicate.** Admissions → **New application** with the same
   guardian phone as step 4 and a different child → the page says the phone number is
   already on file; Admit → the pupil joins that family (Families and QR shows both). A third
   application with the step-4 child's name and birthday → Admit is refused ("already a pupil").

9. **Decline and reopen.** Decline an application with a reason → it leaves the board and
   shows under the **Declined** chip. **Reopen** → back in Received.

10. **Permissions.** Sign in as someone only in **Director** → the pipeline and applications
    show, with no New application, Schedule, Admit or Decline buttons. Someone only in
    **Class teacher** → no Admissions menu, and `/admissions` goes to "no access".

11. **Form off.** Untick "Take online applications" → the link shows "Not taking online
    applications".

12. **Phone.** Narrow the browser to phone width → the pipeline is a list of cards; the
    application page and the public form fit the screen.
