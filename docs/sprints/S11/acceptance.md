# S11 — acceptance steps

1. **All automated checks.** `npm run check`
   - `s11-portal` covers the plan's acceptance: a parent with two children switches between them;
     a blocked parent cannot open the result link; a link expires and can be re-issued.
   - Also: parent accounts, the digits check and lock, WhatsApp sharing, bank reference,
     own phone and email, permission refusals, tenant isolation of the two new tables.
   - Vitest is blocked on this computer by Windows Application Control; GitHub CI runs it.

2. **Start the app.** `npm run dev` applies migrations 0024 and 0025.

3. **Parent sign-in.** Give a guardian of two pupils your test email. At /sign-in enter it.
   - The email arrives (http://localhost:3000/dev/mail). The link opens a page with **Sign in**.
   - Pressing it signs in; the parent lands on **/parent** with bottom tabs
     Home · Attendance · Results · Fees · More.

4. **Two children.** Tap each child's name: the card, tiles and links change to that child.
   Changing `?child=` to another family's pupil shows nothing of theirs.

5. **Fee block.** After the block date with school fees unpaid, Results shows
   "Results are hidden until school fees are paid" with the bank details.

6. **Bank reference.** Fees → I have paid: enter a reference, amount and date. It shows as
   "Waiting for the school"; the Accountant confirms it in Fees; the receipt opens for the parent.

7. **Contact details.** More → change phone or email. The school office and the old email get
   a message; the parent now signs in with the new email.

8. **Result links** (Administration or Administrator). Results → Result links → Create links.
   - Open one: copy the link or Send on WhatsApp (opens wa.me with the message).
   - Open the link signed out: it asks for the last four digits. Five wrong tries lock it;
     **Unlock** reopens it.
   - A pupil with unpaid school fees after the block date sees the fee notice, not the card.
   - **Re-issue**: the old link says "This link has been withdrawn".
   - The Director sees the list and can revoke, but sees no link to copy.
