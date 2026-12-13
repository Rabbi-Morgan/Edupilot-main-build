import { boolean, customType, integer, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";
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
  // S8: the name printed under the Head of School signature line on report cards.
  headName: text("head_name").notNull().default(""),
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
  // S21: the ID card design the school picked (Figma A05.6): classic | bold | landscape.
  idCardDesign: text("id_card_design").notNull().default("classic"),
  // The public application form at /apply/<slug> (S4). Off until the school turns it on.
  applicationsOpen: boolean("applications_open").notNull().default(false),
  // A line shown at the top of the public form, e.g. "Applications for September 2027 entry".
  applicationsIntro: text("applications_intro").notNull().default(""),
  // S5: true = open days come from the calendar (term weekdays minus holidays); false =
  // "calendar not used", an admin ticks open days by hand (table open_days).
  calendarUsed: boolean("calendar_used").notNull().default(true),
  // S6 attendance settings (School setup → Attendance). The time zone decides what "today" and
  // "08:10" mean at the gate; the two times are "HH:MM" in that zone.
  timeZone: text("time_zone").notNull().default("Africa/Lagos"),
  lateAfter: text("late_after").notNull().default("08:00"),
  // After this time a scan-out no longer removes the afternoon, and registers the class teacher
  // did not confirm count as confirmed automatically (owner's choice, S6).
  dayEndsAt: text("day_ends_at").notNull().default("14:00"),
  // S9 fee settings (Fees → Fee items): weeks after the term opens before unpaid school fees
  // hide results (brief 14.3: 6), and days from issue until an invoice is due.
  feeBlockWeeks: integer("fee_block_weeks").notNull().default(6),
  invoiceDueDays: integer("invoice_due_days").notNull().default(14),
  // S10: the time the absence messages go out each school day (Notices → Delivery settings).
  // 10:30 so they reach parents before the brief's 11:00 cutoff, with time for a retry.
  absenceSendAt: text("absence_send_at").notNull().default("10:30"),
  // S12 bus fee for a pupil who joins after the term opens (Transport → Zones). The school's
  // rule is unconfirmed (plan S12), so the default is a full-term charge:
  //   full_term — issuing invoices bills the whole zone fee to every pupil on a bus;
  //   manual    — only pupils on a bus from the first day of term are billed; the Accountant
  //               enters a charge for later joiners (Transport → Mid-term join or leave).
  busMidTermRule: text("bus_mid_term_rule").$type<"full_term" | "manual">().notNull().default("full_term"),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export type SchoolProfile = typeof schoolProfiles.$inferSelect;
