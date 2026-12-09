# S9 — data and API

## Tables added

All six are tenant-scoped (`school_id`), with row-level security (a copy of the `school_notes`
policy). They grant select, insert, update and delete to `edupilot_app`, and have
tenant-isolation tests in `tests/s9-fees.test.ts` ("tenant isolation").

- Created in `drizzle/0019_s9_fees.sql`, plus `0021_s9_adjustment_target.sql` (`adjusts_line_id`).
- Grants, policies, the seed function and the three new permissions are in
  `drizzle/0020_s9_rls.sql`.
- Amounts are whole naira (`integer`).

### fee_items

| Column | Type | Notes |
|---|---|---|
| id | uuid PK | |
| school_id | uuid FK → schools | |
| name, category | text | |
| amount | integer | naira |
| blocks_access | boolean | "counts toward the fee block" (school fees) |
| applies_to | text | all / levels / classes / pupils |
| targets | text[] | level keys, class ids or pupil ids |
| schedule | text | term / session / once |
| allow_instalments | boolean | payment plan |
| status | text | active / draft |
| updated_by, created_at, updated_at | | |

### invoices

| Column | Type | Notes |
|---|---|---|
| id | uuid PK | |
| school_id, pupil_id, term_id | uuid | unique (pupil_id, term_id) |
| number | text | "INV-1001", unique per school |
| issued_on, due_on | date | due = issued + the school's "days until due" |
| issued_by, created_at | | |

### invoice_lines

The snapshot. Never edited or deleted.

| Column | Type | Notes |
|---|---|---|
| id, school_id, invoice_id | uuid | |
| fee_item_id | uuid FK (set null) | where a fee line came from |
| kind | text | fee / adjustment |
| name, amount | text, integer | adjustments are negative except late fees |
| blocks_access, allow_instalments | boolean | copied from the fee item (adjustments copy their fee line) |
| adjustment_type | text | discount / scholarship / waiver / late_fee / credit |
| adjusts_line_id | uuid FK → invoice_lines | the fee line an adjustment changes |
| reason, created_by, created_at | | |

### payments

| Column | Type | Notes |
|---|---|---|
| id, school_id, invoice_id | uuid | |
| reference | text | unique per school, ignoring case, among non-rejected payments |
| claimed_amount | integer | what the parent reported |
| transfer_date | date | used for "paid on time" in instalment plans |
| status | text | claimed / confirmed / rejected / reversed |
| confirmed_amount | integer | only this changes the balance |
| receipt_number | text | "RCT-1001-01", unique per school |
| note | text | reason for a rejection or reversal |
| recorded_by, recorded_at, decided_by, decided_at, reversed_by, reversed_at | | recorded_by ≠ decided_by is enforced in the service |

### instalment_plans

| Column | Type | Notes |
|---|---|---|
| invoice_id | uuid PK FK → invoices | |
| school_id | uuid | |
| instalments | jsonb | `[{ dueOn, amount }]`, adding up to the invoice total |
| approved_by, approved_at | | replaced by a new approval (audited) |

### fee_block_overrides

| Column | Type | Notes |
|---|---|---|
| id, school_id, pupil_id | uuid | |
| reason | text | required |
| expires_on | date, null | null = no last day |
| created_by, created_at | | |

## Columns added

| Table | Column | Type | Notes |
|---|---|---|---|
| school_profiles | fee_block_weeks | integer, default 6 | weeks after the term opens before the block |
| school_profiles | invoice_due_days | integer, default 14 | |

## Permissions added

| Key | Label | Default groups |
|---|---|---|
| `fees.items` | Set up fee items | Administration, Director, Accountant |
| `fees.override` | Override the fee block | Administration, Accountant, Director |
| `payments.record` | Record payments | Administration, Accountant, Director |

`fees.view` (totals, issuing, adjustments, instalment plans) and `payments.confirm` stay locked to
the Director and the Accountant.

## Pages

| Path | Who | Purpose |
|---|---|---|
| /fees?term=&tab=&q=&payment= | `fees.view`, `payments.record` or `fees.override`; tiles and session totals only with `fees.view` | Figma A08: tabs All invoices / To confirm / Overdue / Receipts, Issue invoices |
| /fees/items | `fees.items` or `fees.view` | Figma A08.4: fee items and fee settings |
| /fees/items/new, /fees/items/[id] | `fees.items` | Add or edit a fee item |
| /fees/invoices/[id] | as /fees; each form checks its own permission | Figma A08.2 |
| /print/receipts/[id] | as /fees | Figma A08.3: A4 receipt |

## Server actions (`src/features/fees/actions.ts`)

| Action | Permission | Audit record |
|---|---|---|
| saveFeeItemAction | `fees.items` | `fee_item.created`, `fee_item.changed` |
| saveFeeSettingsAction | `fees.items` | `fee_settings.changed` |
| issueInvoicesAction | `fees.view` | `invoices.issued` |
| recordPaymentAction | `payments.record` | `payment.recorded` |
| confirmPaymentAction | `payments.confirm`, not the recorder | `payment.confirmed` |
| rejectPaymentAction | `payments.confirm` | `payment.rejected` |
| reversePaymentAction | `payments.confirm` | `payment.reversed` |
| addAdjustmentAction | `fees.view` | `invoice.adjusted` |
| setInstalmentPlanAction | `fees.view` | `instalment_plan.approved` |
| overrideFeeBlockAction | `fees.override` | `fee_block.overridden` |

## For S11 (parent portal) and S12 (transport)

- `resultsHiddenFromParents(tx, pupilId)` in `src/features/fees/block.ts`: call it before showing
  a parent a report card or a result link.
- The bus fee becomes a fee item (S12 can add it with `applies_to = 'pupils'` or a new rule).
