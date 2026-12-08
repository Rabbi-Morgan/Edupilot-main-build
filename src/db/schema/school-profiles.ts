import { customType, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { schools } from "./schools";

// Postgres "bytea" (raw bytes), used for the logo. Drizzle has no built-in type for it.
const bytea = customType<{ data: Buffer }>({ dataType: () => "bytea" });

// One row per school: everything about the school except its name (which stays on
// `schools`). Created for every school by edupilot_seed_school. Figma A03.1.
export const schoolProfiles = pgTable("school_profiles", {
  schoolId: uuid("school_id")
    .primaryKey()
    .references(() => schools.id, { onDelete: "cascade" }),
  shortName: text("short_name").notNull().default(""),
  motto: text("motto").notNull().default(""),
  schoolType: text("school_type").notNull().default(""),
  address: text("address").notNull().default(""),
  phone: text("phone").notNull().default(""),
  email: text("email").notNull().default(""),
  website: text("website").notNull().default(""),
  // indigo | teal | rose — the `data-theme` value in src/styles/tokens.css.
  theme: text("theme").notNull().default("indigo"),
  // The one bank account parents pay into (shown to them from S9/S11).
  bankName: text("bank_name").notNull().default(""),
  bankAccountName: text("bank_account_name").notNull().default(""),
  bankAccountNumber: text("bank_account_number").notNull().default(""),
  // Logo bytes live in the database (owner's choice, docs/DECISIONS.md); max 2 MB.
  logo: bytea("logo"),
  logoType: text("logo_type"),
  logoUpdatedAt: timestamp("logo_updated_at", { withTimezone: true }),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export type SchoolProfile = typeof schoolProfiles.$inferSelect;
