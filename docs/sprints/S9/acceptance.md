# S9 — acceptance steps

Run these in PowerShell from the project folder. The expected results are under each step.

1. **All automated checks.** `npm run check`
   - Lint and type-check print no errors, and every Vitest file passes.
   - The S9 file is `s9-fees`. Its plan acceptance tests:
     - an unpaid pupil is not blocked on day 42, is blocked on day 43, and is unblocked by
       confirmation;
     - a pupil on an instalment plan stays unblocked while on schedule;
     - totals only for the Accountant and the Director.
   - **On this computer Vitest is blocked** by Windows Application Control. GitHub CI runs it
     on every push.

2. **Start the app.** `npm run dev`. This applies migrations 0019 to 0021 the first time.
   Administration, the Accountant and the Director now see **Fees** in the menu. The
   Administrator does not.

3. **Bank account.** School setup → School profile: fill in the bank name, account name and
   account number. Parents see these on the invoice email, and staff see them on the Record
   payment form.

4. **Fee items** (sign in as Administration, the Accountant or the Director).
   - Fees → Fee items → **Add fee item**. Example: "School fees · Primary", amount 185000,
     Chosen levels → Primary. Tick **Counts toward the fee block** and **Instalments allowed**.
   - Add "Books", 22000, all pupils, once a session.
   - The list shows both, with **Fee block** and **Instalments** chips.

5. **Issue invoices** (as the Accountant or the Director). On Fees, press **Issue invoices for
   …**.
   - The message says how many were issued.
   - The tiles show the billed total.
   - A parent with an email address gets the invoice and the bank account (see
     http://localhost:3000/dev/mail).

6. **Totals only for Accountant and Director.** Sign in as Administration and open Fees.
   - You see the invoice lists, but no tiles, no session line and no Issue button.
   - As the Administrator, Fees is not in the menu, and /fees goes to No access.

7. **Fee block, day 43.** If the open term began more than 6 weeks ago, Fees shows **Fee block
   is on** with the number of pupils.
   - The invoice page says "Fee block on since …" (the date is day 43).
   - Results → Report cards → the class marks those pupils with **Fee block**.

8. **Record, then confirm.**
   - On an invoice, record a transfer: reference, amount and date. It shows "To confirm".
   - The same person pressing **Confirm payment** is refused ("someone else must confirm it").
   - Sign in as another Accountant or the Director. Fees → **To confirm** → **Confirm
     payment**.
   - The receipt number appears and the parent gets the receipt email.
   - Once the school fees line is fully paid, the fee block for that pupil is gone.

9. **Receipt.** On Receipts or the invoice, open the RCT number.
   - The A4 receipt shows billed and "paid now" per line, the amount received, the balance and
     "Confirmed by …".
   - **Print or save as PDF** opens the print dialog.

10. **Instalments.** On an invoice whose item allows instalments, as the Accountant: **Approve
    an instalment plan** with two dates and amounts that add up to the total.
    - While each instalment is paid by its date, the banner says "Instalments on schedule".

11. **Override.** As Administration, on a blocked invoice: **Lift the fee block** with a reason
    and an optional last day.
    - The banner shows "Block lifted until …".
    - The audit log shows the override.

12. **Reject and reverse.**
    - Reject a claim with a reason. The reference can then be used again.
    - Reverse a confirmed payment with a reason. The balance and the block come back, and the
      receipt shows "Reversed".
