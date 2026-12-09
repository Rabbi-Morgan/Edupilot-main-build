import { sql } from "drizzle-orm";
import { type AnyPgColumn, boolean, date, index, integer, jsonb, pgTable, text, timestamp, unique, uniqueIndex, uuid } from "drizzle-orm/pg-core";
import { pupils } from "./people";
import { schools } from "./schools";
import { terms } from "./calendar";
import { users } from "./users";

// S9 fees and payments (brief section 14, Figma A08). Amounts are whole naira (integers):
// school fees are never billed in kobo, and integers never round wrongly.

export type FeeAppliesTo = "all" | "levels" | "classes" | "pupils";
export type FeeSchedule = "term" | "session" | "once";
export type FeeItemStatus = "active" | "draft";

// Something the school charges for, e.g. "School fees · Primary 4 to 6" (Figma A08.4).
// Nothing is predefined: each school adds its own. Editing an item never changes invoices
// already issued (they keep a copy of name and amount in invoice_lines).
export const feeItems = pgTable(
  "fee_items",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    schoolId: uuid("school_id")
      .notNull()
      .references(() => schools.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    // Free text, e.g. "Tuition", "Books", "Uniform".
    category: text("category").notNull().default(""),
    amount: integer("amount").notNull(),
    // "Counts toward the fee block": only the school fees item (brief 14.3).
    blocksAccess: boolean("blocks_access").notNull().default(false),
    appliesTo: text("applies_to").$type<FeeAppliesTo>().notNull().default("all"),
    // Level keys, class ids or pupil ids, depending on appliesTo. Empty for "all".
    targets: text("targets").array().notNull().default(sql`'{}'::text[]`),
    // term = every term; session = once a session; once = once per pupil, ever.
    schedule: text("schedule").$type<FeeSchedule>().notNull().default("term"),
    // Payment plan: full only (false) or instalments allowed (true).
    allowInstalments: boolean("allow_instalments").notNull().default(false),
    // Draft items are not billed (Figma A08.4 "Draft").
    status: text("status").$type<FeeItemStatus>().notNull().default("active"),
    updatedBy: uuid("updated_by").references(() => users.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("fee_items_school_idx").on(table.schoolId)],
);

// One pupil's bill for one term (Figma A08.2). Issued once; the lines are a snapshot.
export const invoices = pgTable(
  "invoices",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    schoolId: uuid("school_id")
      .notNull()
      .references(() => schools.id, { onDelete: "cascade" }),
    pupilId: uuid("pupil_id")
      .notNull()
      .references(() => pupils.id, { onDelete: "cascade" }),
    termId: uuid("term_id")
      .notNull()
      .references(() => terms.id, { onDelete: "restrict" }),
    // "INV-1001", counted per school.
    number: text("number").notNull(),
    issuedOn: date("issued_on", { mode: "string" }).notNull(),
    dueOn: date("due_on", { mode: "string" }).notNull(),
    issuedBy: uuid("issued_by").references(() => users.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    unique("invoices_school_number_unique").on(table.schoolId, table.number),
    unique("invoices_pupil_term_unique").on(table.pupilId, table.termId),
    index("invoices_school_term_idx").on(table.schoolId, table.termId),
  ],
);

export type AdjustmentType = "discount" | "scholarship" | "waiver" | "late_fee" | "credit";

// A line on an invoice: a fee (copied from the fee item) or an adjustment (discount,
// scholarship, waiver, late fee, credit) with its reason. Lines are never edited or deleted.
export const invoiceLines = pgTable(
  "invoice_lines",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    schoolId: uuid("school_id")
      .notNull()
      .references(() => schools.id, { onDelete: "cascade" }),
    invoiceId: uuid("invoice_id")
      .notNull()
      .references(() => invoices.id, { onDelete: "cascade" }),
    feeItemId: uuid("fee_item_id").references(() => feeItems.id, { onDelete: "set null" }),
    kind: text("kind").$type<"fee" | "adjustment">().notNull().default("fee"),
    name: text("name").notNull(),
    // Negative for discounts, scholarships, waivers and credits.
    amount: integer("amount").notNull(),
    blocksAccess: boolean("blocks_access").notNull().default(false),
    allowInstalments: boolean("allow_instalments").notNull().default(false),
    adjustmentType: text("adjustment_type").$type<AdjustmentType>(),
    // The fee line an adjustment changes (it takes that line's fee-block flag).
    adjustsLineId: uuid("adjusts_line_id").references((): AnyPgColumn => invoiceLines.id, { onDelete: "cascade" }),
    reason: text("reason").notNull().default(""),
    createdBy: uuid("created_by").references(() => users.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("invoice_lines_invoice_idx").on(table.invoiceId)],
);

export type PaymentStatus = "claimed" | "confirmed" | "rejected" | "reversed";

// A bank transfer against an invoice. Recorded as "claimed"; only the confirmed amount
// changes the balance. Never deleted: a mistake is fixed by reversing it (brief 14.2).
export const payments = pgTable(
  "payments",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    schoolId: uuid("school_id")
      .notNull()
      .references(() => schools.id, { onDelete: "cascade" }),
    invoiceId: uuid("invoice_id")
      .notNull()
      .references(() => invoices.id, { onDelete: "cascade" }),
    reference: text("reference").notNull(),
    claimedAmount: integer("claimed_amount").notNull(),
    transferDate: date("transfer_date", { mode: "string" }).notNull(),
    status: text("status").$type<PaymentStatus>().notNull().default("claimed"),
    confirmedAmount: integer("confirmed_amount"),
    // "RCT-1001-01", given when the payment is confirmed.
    receiptNumber: text("receipt_number"),
    // Why it was rejected or reversed.
    note: text("note").notNull().default(""),
    recordedBy: uuid("recorded_by").references(() => users.id, { onDelete: "set null" }),
    recordedAt: timestamp("recorded_at", { withTimezone: true }).notNull().defaultNow(),
    decidedBy: uuid("decided_by").references(() => users.id, { onDelete: "set null" }),
    decidedAt: timestamp("decided_at", { withTimezone: true }),
    reversedBy: uuid("reversed_by").references(() => users.id, { onDelete: "set null" }),
    reversedAt: timestamp("reversed_at", { withTimezone: true }),
  },
  (table) => [
    index("payments_invoice_idx").on(table.invoiceId),
    // A bank reference is used once (rejected claims free it again). The service checks
    // first to show a friendly message; this index is the safety net.
    uniqueIndex("payments_school_reference_unique")
      .on(table.schoolId, sql`lower(${table.reference})`)
      .where(sql`${table.status} <> 'rejected'`),
    unique("payments_school_receipt_unique").on(table.schoolId, table.receiptNumber),
  ],
);

export type Instalment = { dueOn: string; amount: number };

// An approved instalment plan for one invoice. While every instalment is paid by its due
// date the pupil is not blocked; one missed instalment ends that (brief 14.3).
export const instalmentPlans = pgTable("instalment_plans", {
  invoiceId: uuid("invoice_id")
    .primaryKey()
    .references(() => invoices.id, { onDelete: "cascade" }),
  schoolId: uuid("school_id")
    .notNull()
    .references(() => schools.id, { onDelete: "cascade" }),
  instalments: jsonb("instalments").$type<Instalment[]>().notNull(),
  approvedBy: uuid("approved_by").references(() => users.id, { onDelete: "set null" }),
  approvedAt: timestamp("approved_at", { withTimezone: true }).notNull().defaultNow(),
});

// Lifts the fee block for one pupil, with a reason and an optional last day (brief 14.3).
export const feeBlockOverrides = pgTable(
  "fee_block_overrides",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    schoolId: uuid("school_id")
      .notNull()
      .references(() => schools.id, { onDelete: "cascade" }),
    pupilId: uuid("pupil_id")
      .notNull()
      .references(() => pupils.id, { onDelete: "cascade" }),
    reason: text("reason").notNull(),
    // Null = no last day.
    expiresOn: date("expires_on", { mode: "string" }),
    createdBy: uuid("created_by").references(() => users.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("fee_block_overrides_pupil_idx").on(table.pupilId)],
);

export type FeeItem = typeof feeItems.$inferSelect;
export type Invoice = typeof invoices.$inferSelect;
export type InvoiceLine = typeof invoiceLines.$inferSelect;
export type Payment = typeof payments.$inferSelect;
