# S23 — acceptance steps

Plan's acceptance: prepare, pay and see the Director view the run; the Administrator gets no
menu item and a 403 on the URL; totals match a hand calculation for 5 staff.

1. **Automated checks.** `npm run check`. `tests/s23-payroll.test.ts` covers the rules, who may do
   what, the switch, pay records, the 5-staff hand calculation (below), paying and locking, past
   runs unchanged, payslip email, Add staff with a sign-in, Staff ID, staff cards, isolation.

2. **Switch on.** Platform Console → the school → Features → Payroll on.

3. **Prepare (Accountant).** Payroll → Pay structure → Add for five staff:
   Tunde 210,000 + Transport 15,000; Funke 195,000 + Housing 20,000; Grace 260,000; Musa 95,000;
   Mary 70,000 (status On leave). Payroll runs → Start run. On the run: Tunde deduction
   "Salary advance, 20000"; Musa "Uniform, 5000".
   Hand calculation: 205,000 + 215,000 + 260,000 + 90,000 = **₦770,000**; Mary held.

4. **Pay.** Mark Grace paid; Mark all paid. The run shows Paid 4, Held 1, and is locked.
   Bank schedule prints the four with full account numbers. Open a payslip: Download PDF, Send to
   staff (see /dev/mail).

5. **Director.** Staff → Payroll runs: the same run, view only, Export downloads the CSV.

6. **Administrator.** No Payroll menu item; `/payroll`, `/payroll/runs` open No access.

7. **Staff cards.** Staff → Add staff with a photo; Staff → Staff ID cards → Print. Scan the card
   at the gate: "Staff card: … Staff arrivals are not recorded here."
