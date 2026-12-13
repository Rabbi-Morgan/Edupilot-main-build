# S23 — Staff list and basic payroll

Goal (plan): the Accountant can prepare and pay staff; the Director can see it. Figma A19.

Owner's answers (2026-12-13):

- Pay lines as the plan says: basic salary and fixed monthly allowances on the pay record,
  deductions typed by hand in each run. Net pay = basic + allowances − deductions. No tax or
  pension (Figma A19.4 said "basic salary only"; DESIGN-GAPS #182).
- "Send to staff" emails the payslip; "Bank schedule" is a printable list to hand to the bank
  (no bank upload file).
- Staff ID cards come in S23 (from S21): staff photo, Staff ID, start date and employment type on
  Add staff, and cards in the three pupil designs with staff wording.

## Built

- **Who:** Accountant prepares and pays (`payroll.manage`), Director views (`payroll.view`), the
  Administrator has neither: no menu item, `/no-access` on the URLs, refused by every service.
  Both go off with the school's payroll switch (S19, off until the school asks).
- **Pay structure** (`/payroll`, A19.4) and **pay record** (`/payroll/staff/[id]`, A19.10): basic
  salary, allowances, pay day, bank, 10-digit account (shown ****4821 elsewhere, in the audit too).
- **Runs** (`/payroll/runs`, A19.5 / A19.8): one per month; starting a run copies every pay record
  (on leave starts held; left and no record are skipped), so later changes never alter it.
- **Run** (`/payroll/runs/[id]`, A19.6 / A19.9): deductions per person, hold / release, mark paid,
  Mark all paid (locks the run). Director: view only with Export (CSV, masked accounts).
- **Payslip** (A19.7): screen, A4 print / PDF (browser print), Send to staff by email.
- **Bank schedule:** A4 list of the run with full account numbers. Accountant only.
- **Add staff** (A19.2): photo, start date, employment type, Staff ID (WIS-S-0049, numbered for
  existing staff by the migration), Sign-in role (Administrator only: creates the account and
  sends the S18 invitation).
- **Staff ID cards** (`/staff/id-cards`, `/print/staff-cards`): print, reprint, report lost;
  `STAFF:` QR. The gate names a staff card and records nothing.
- Every pay record change, deduction, hold, payment, run paid, payslip sent and card print is
  audited in the same transaction.

Tables: `pay_records`, `payroll_runs`, `payroll_lines` (RLS, grants, isolation test); staff
columns; `id_cards.staff_id`. Tests: `tests/s23-payroll.test.ts`. Gaps: #180–#185.
