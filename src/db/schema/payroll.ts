import { date, index, integer, jsonb, pgTable, text, timestamp, unique, uuid } from "drizzle-orm/pg-core";
import { schools } from "./schools";
import { staff } from "./staff";
import { users } from "./users";

// S23 basic payroll (Figma A19.4–A19.10). Amounts are whole naira, as in fees.
export type PayItem = { name: string; amount: number };

// A staff member's pay record (Figma A19.10 Edit pay record): basic salary, fixed monthly
// allowances (owner's choice: the plan's pay lines), pay day and bank. One per staff member.
export const payRecords = pgTable(
  "pay_records",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    schoolId: uuid("school_id")
      .notNull()
      .references(() => schools.id, { onDelete: "cascade" }),
    staffId: uuid("staff_id")
      .notNull()
      .references(() => staff.id, { onDelete: "cascade" }),
    basicSalary: integer("basic_salary").notNull(),
    allowances: jsonb("allowances").$type<PayItem[]>().notNull().default([]),
    // "Last working day", "25th"… shown on the record; runs are made by hand each month.
    payDay: text("pay_day").notNull().default(""),
    bankName: text("bank_name").notNull().default(""),
    accountNumber: text("account_number").notNull().default(""),
    accountName: text("account_name").notNull().default(""),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [unique("pay_records_staff_unique").on(table.staffId), index("pay_records_school_idx").on(table.schoolId)],
);

export type PayrollRunStatus = "draft" | "paid";

// One run per month (Figma A19.5): prepared, then paid. A paid run is locked.
export const payrollRuns = pgTable(
  "payroll_runs",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    schoolId: uuid("school_id")
      .notNull()
      .references(() => schools.id, { onDelete: "cascade" }),
    // The first day of the month, e.g. 2026-11-01.
    month: date("month", { mode: "string" }).notNull(),
    status: text("status").$type<PayrollRunStatus>().notNull().default("draft"),
    preparedBy: uuid("prepared_by").references(() => users.id, { onDelete: "set null" }),
    paidAt: timestamp("paid_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [unique("payroll_runs_month_unique").on(table.schoolId, table.month)],
);

export type PayLineStatus = "unpaid" | "paid" | "held";

// One staff member in one run (Figma A19.6). The pay record is copied in when the run starts,
// so later changes never alter a past run ("Past runs do not change").
export const payrollLines = pgTable(
  "payroll_lines",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    schoolId: uuid("school_id")
      .notNull()
      .references(() => schools.id, { onDelete: "cascade" }),
    runId: uuid("run_id")
      .notNull()
      .references(() => payrollRuns.id, { onDelete: "cascade" }),
    staffId: uuid("staff_id").references(() => staff.id, { onDelete: "set null" }),
    staffName: text("staff_name").notNull(),
    position: text("position").notNull().default(""),
    email: text("email").notNull().default(""),
    bankName: text("bank_name").notNull().default(""),
    accountNumber: text("account_number").notNull().default(""),
    accountName: text("account_name").notNull().default(""),
    basicSalary: integer("basic_salary").notNull(),
    allowances: jsonb("allowances").$type<PayItem[]>().notNull().default([]),
    // Entered by hand in the run (plan: no tax or pension calculation).
    deductions: jsonb("deductions").$type<PayItem[]>().notNull().default([]),
    netPay: integer("net_pay").notNull(),
    status: text("status").$type<PayLineStatus>().notNull().default("unpaid"),
    paidAt: timestamp("paid_at", { withTimezone: true }),
  },
  (table) => [unique("payroll_lines_run_staff_unique").on(table.runId, table.staffId), index("payroll_lines_run_idx").on(table.runId)],
);

export type PayRecord = typeof payRecords.$inferSelect;
export type PayrollRun = typeof payrollRuns.$inferSelect;
export type PayrollLine = typeof payrollLines.$inferSelect;
