# S9 — where to edit

| I want to change… | Edit this | Notes |
|---|---|---|
| The fee block rule (day 43, instalments, overrides) | `src/features/fees/block-rule.ts` | Plain functions, tested in `tests/s9-fees.test.ts` |
| Which pupils are blocked today; the S11 hook | `src/features/fees/block.ts` → `blockedPupils`, `resultsHiddenFromParents` | Worked out each time, never stored |
| Totals, payment order (school fees first), receipt "paid now", invoice status | `src/features/fees/ledger-calc.ts` | Plain functions |
| How invoices are loaded with lines, payments and plan | `src/features/fees/ledger.ts` → `loadInvoices` | Every fee page reads through it |
| Fee item fields, "Applies to", "Billed" choices | `src/features/fees/items.ts`; form `ui/FeeItemForm.tsx` | |
| Fee settings (weeks before the block, days until due) | `items.ts` → `saveFeeSettings`; columns on `school_profiles` | |
| Issuing invoices, numbering, the overview and its totals | `src/features/fees/invoices.ts` | `issueInvoices`, `getFeesOverview`, `getInvoicePage` |
| Record / confirm / reject / reverse, fraud checks, receipt numbers | `src/features/fees/payments.ts` | |
| Adjustments, instalment plans, fee block overrides | `src/features/fees/adjustments.ts` | |
| The receipt | `src/features/fees/receipt.ts`; page `src/app/print/receipts/[id]/page.tsx` | A4 sizes from `report-card.module.css` plus `ui/fees.module.css` |
| Invoice and receipt email wording | `src/features/fees/emails.ts` | Switches: School setup → Notifications |
| Who opens which fee page | `src/features/fees/access.ts` | Each service also checks its own permission |
| Naira format and amount input | `src/features/fees/money.ts` | Whole naira |
| Pages | `src/app/(app)/fees/` (overview, items, invoices/[id]) | Confirm panel: `ui/ConfirmPanel.tsx` |
| Styles | `src/features/fees/ui/fees.module.css` | Tokens only |
| Default groups for the three new permissions | `edupilot_seed_school` in a **new** migration (copy `drizzle/0020_s9_rls.sql`) | Existing schools: the Permissions matrix |
| Menu link | `src/app/(app)/layout.tsx` → "Fees" | |
| Fee block note on report cards | `src/features/reports/cards.ts` (`feeBlocked`) and `src/app/(app)/results/reports/[armId]/page.tsx` | |
