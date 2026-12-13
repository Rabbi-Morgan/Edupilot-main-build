import { boolean, date, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";

// Where a school is on the platform (Platform Console, Figma P01, P01.7):
//   onboarding  added in the console; becomes active when its first Administrator sets a password
//   active      in use (every school made before the console is active)
//   grace       the licence has lapsed: sign-in works, the Administrator sees a banner until grace_ends_on
//   suspended   staff and parents cannot sign in; data is kept and the gate keeps recording scans
export type SchoolStatus = "onboarding" | "active" | "grace" | "suspended";

// One row per school. Wakefield is just the first row, never special code.
// The school app may read its own row (RLS) but changes only its name; status and feature
// switches are set by the platform owner in the console.
export const schools = pgTable("schools", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull(),
  slug: text("slug").notNull().unique(),
  status: text("status").$type<SchoolStatus>().notNull().default("active"),
  // Grace period only: the last day of grace (Figma P01.7 "Grace ends on").
  graceEndsOn: date("grace_ends_on"),
  // Why the owner set the current status (required for every change, also in platform_audit).
  statusReason: text("status_reason").notNull().default(""),
  // Feature switches (Figma P01.8). The school app reads them (src/features/school-features/)
  // and hides a module that is off, on the server as well as in the menu.
  featureGate: boolean("feature_gate").notNull().default(true),
  featureFees: boolean("feature_fees").notNull().default(true),
  // Off until the school asks (P01.8); the payroll module comes in S23.
  featurePayroll: boolean("feature_payroll").notNull().default(false),
  // The ID card module comes in S21.
  featureIdCards: boolean("feature_id_cards").notNull().default(true),
  featureLandscapeCards: boolean("feature_landscape_cards").notNull().default(true),
  featureSms: boolean("feature_sms").notNull().default(true),
  featureParentPortal: boolean("feature_parent_portal").notNull().default(true),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export type School = typeof schools.$inferSelect;
