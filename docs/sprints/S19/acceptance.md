# S19 — acceptance steps

Plan's acceptance: create a school end to end and sign in as its Administrator through the S18
invitation; suspend it and see sign-in blocked while the gate still records; turn payroll off and
see the module disappear; Support cannot change anything.

1. **Automated checks.** `npm run check`. `tests/platform-console.test.ts` covers two-step
   sign-in (codes, recovery codes, lock), Support refused on every change, Add school end to end
   with the Administrator signing in, suspension (sign-in blocked, gate session keeps scanning,
   reason and email), Grace period, resend invitation, feature switches removing permissions,
   Import schools, and that no school account reaches the console.

2. **Two-step sign-in.** `npm run console:owner -- you@example.com "Your Name"`, open the link,
   choose a password, scan the QR code with an authenticator app, type the code, keep the
   recovery codes. Sign out and in again: the code is asked for.

3. **Create a school.** Schools → Add school. Fill the four steps (try a taken web address and
   a logo under 300 px: both refused at Continue). Review → Create school. The invitation link
   shows once and is in /dev/mail. Open it, set a password, sign in as the Administrator.

4. **Suspend.** On the school, Change status → Suspended, with a reason. Its Administrator gets
   an email. Signing in is refused; a Gate Staff phone already on /gate keeps scanning.

5. **Feature switches.** Feature switches → Fees off → Save. The Accountant's Fees menu is gone
   and /fees shows No access. (Payroll has no module yet: S23 reads its switch.)

6. **Support.** `npm run console:owner -- helper@example.com "Helper" --support`. Signed in as
   Support: pages open, change buttons are hidden, and the server refuses changes.

7. **Import schools.** Schools → Import schools → Download the template, add rows (one with a
   bad email), choose the file: the bad row is marked; Import valid rows.
