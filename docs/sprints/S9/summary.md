# S9 Fees and payments — summary

Goal from the plan: invoices, bank-transfer confirmation, receipts and fee blocks.

## What you have now

- **Fees** in the menu, for Administration, the Accountant and the Director. The tech
  Administrator sees nothing about fees, as the brief asks.
- **Fee items** (Fees → Fee items, Figma A08.4). Nothing is predefined. Each item has:
  - name, category and amount (whole naira);
  - who it applies to: all pupils, chosen levels, chosen classes, or chosen pupils by School ID;
  - how often it is billed: each term, once a session, or once per pupil;
  - **Counts toward the fee block** (tick it for school fees only);
  - **Instalments allowed** (the payment plan);
  - Active or Draft (draft items are not billed).

  Editing an item changes new invoices only. The same page holds the **fee settings**: weeks
  before the fee block (6) and days until an invoice is due (14).
- **Issue invoices** (Fees, Accountant and Director only). One invoice per pupil for the chosen
  term, numbered INV-1001, INV-1002, …
  - Names and amounts are copied in, so later edits never change an issued invoice.
  - Issuing again bills only pupils who have no invoice for the term yet.
  - The parent gets the invoice by email, with the school's bank account, if "New invoice"
    messages are on.
- **Fees and payments** (`/fees`, Figma A08), with four tabs:
  - **All invoices** (with search) and **Overdue**;
  - **To confirm**, with the Confirm payment panel;
  - **Receipts**.

  The Accountant and the Director also see:
  - four tiles: billed this term, collected, outstanding, awaiting confirmation;
  - a line of **session totals**.

  Administration sees the lists without any totals.
- **Invoice page** (Figma A08.2): items billed, total, paid, balance, payments, payer, and the
  fee block. On the page:
  - **Record payment**: Administration, Accountant, Director. Shows the school's bank account
    and takes the bank reference, amount and transfer date. A reference can be used only once.
  - **Confirm / Reject**: Accountant and Director. The amount received may differ from the
    claim, and only the confirmed amount changes the balance. **Nobody can confirm a payment
    they recorded themselves.**
  - **Reverse**: undoes a confirmed payment that bounced, with a reason. The receipt stays,
    marked Reversed.
  - **Adjustments** (Accountant, Director): discount, scholarship, waiver, credit or late fee,
    on one fee line, with a reason.
  - **Instalment plan** (Accountant, Director): 2 to 4 instalments that add up to the total.
  - **Lift the fee block** (Administration, Accountant, Director): a reason and an optional
    last day.
- **Receipt** (`/print/receipts/[id]`, Figma A08.3): A4, printed or saved as PDF from the
  browser. Shows:
  - billed and "paid now" per line, amount received, balance outstanding;
  - "Confirmed by … · date".

  The parent is emailed when a payment is confirmed, if "Payment confirmed" is on. The invoice
  and the receipt are two documents (your choice).
- **The fee block**:
  - It starts 6 weeks after the term opens: day 43. The number of weeks is a setting.
  - It applies when anything is unpaid on items that count toward the block (school fees).
    Confirmed money pays school fees first, so a payment lifts the block as soon as possible.
  - It is worked out each time results are opened, so a confirmation lifts it at once.
  - A pupil on an instalment plan is not blocked while every instalment is paid by its date.
    One missed instalment ends that.
  - An override lifts it for one pupil.
  - Staff are never blocked. On Results → Report cards, a class page marks the pupils who are
    under the block.
  - Parents cannot see report cards yet. When the parent portal arrives in S11, it calls
    `resultsHiddenFromParents()`.
- **Audit**: everything is written to the audit log with old and new values:
  - fee items and fee settings;
  - issuing invoices;
  - recording, confirming, rejecting and reversing payments;
  - adjustments, instalment plans and overrides.

## Your choices (this sprint)

| Question | Choice |
|---|---|
| Who confirms payments (plan said Administration / Management / "IT in charge"; brief, matrix and Figma said Accountant and Director) | Accountant and Director |
| Who overrides the fee block | Administration, Accountant and Director (the brief's list) |
| How the parent's bank reference is entered before the parent portal (S11) | Staff record it now (the office types what the parent reports) |
| Invoice and receipt: one document or two | Two documents |

## Not in this sprint

- Payment gateways (plan: out of scope) and the bus fee (S12 adds it to invoices).
- Parents typing the reference themselves (S11 parent portal).
- Export statement, transfer-proof upload, payment reminders, overpayments and carry-forward
  credit, and ending an override early. These are in `docs/BACKLOG.md`.

## Checks

- `npm run lint` and `npm run typecheck` pass.
- `tests/s9-fees.test.ts` covers, and runs in GitHub CI:
  - the day-43 rule, instalments, overrides and payment order (without a database);
  - every permission, allowed and refused on the server;
  - issuing invoices, recording, confirming, rejecting and reversing payments;
  - adjustments, receipts, the two emails and their switch;
  - tenant isolation for the six new tables.
- Browser check in a temporary school (dropped afterwards):
  - the office user added a fee item;
  - the Accountant issued invoices, saw the totals and recorded a transfer, and was refused
    confirming it;
  - the Director confirmed it;
  - the receipt printed at A4 and the two emails arrived;
  - the report card class page marked the blocked pupils.
