// Platform Console: the platform owner's accounts and the platform audit log.
//
// CENTRAL DATA, NOT TENANT DATA: the people who run the platform do not belong to a school, so
// these tables have no school_id. Row-level security is on with no policy and no grant, so the
// school app's restricted role (withSchool) can never read them. Only src/features/platform/
// uses them, on the owner connection (docs/PLATFORM-CONSOLE.md).
import { boolean, customType, date, index, integer, jsonb, pgTable, text, timestamp, unique, uuid } from "drizzle-orm/pg-core";
import { schools } from "./schools";

// owner: does everything · support: views and acknowledges only (checked on the server).
export type ConsoleRole = "owner" | "support";

// Someone who runs the platform. Made only with `npm run console:owner` (no sign-up page).
export const platformOwners = pgTable("platform_owners", {
  id: uuid("id").primaryKey().defaultRandom(),
  fullName: text("full_name").notNull(),
  // Lower case.
  email: text("email").notNull().unique(),
  // argon2id (src/features/auth/password.ts). Null until the owner opens the printed link.
  passwordHash: text("password_hash"),
  failedAttempts: integer("failed_attempts").notNull().default(0),
  lockedUntil: timestamp("locked_until", { withTimezone: true }),
  role: text("role").$type<ConsoleRole>().notNull().default("owner"),
  // Two-step sign-in with an authenticator app (src/features/platform/two-step.ts). The secret is
  // encrypted with SECRETS_KEY; null until the person scans the QR code and enters a code.
  totpSecret: text("totp_secret"),
  totpEnabledAt: timestamp("totp_enabled_at", { withTimezone: true }),
  // The last 30-second step a code was accepted for, so one code cannot be used twice.
  totpLastStep: integer("totp_last_step"),
  // One-time recovery codes (SHA-256 hashes); a used one is removed from the list.
  recoveryCodeHashes: text("recovery_code_hashes").array().notNull().default([]),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

// Signed-in devices for the console. Separate from the school app's sessions and cookie.
export const platformSessions = pgTable("platform_sessions", {
  id: uuid("id").primaryKey().defaultRandom(),
  ownerId: uuid("owner_id")
    .notNull()
    .references(() => platformOwners.id, { onDelete: "cascade" }),
  tokenHash: text("token_hash").notNull().unique(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  // Null after the password only: the session opens nothing but the two-step page until the
  // authenticator code is accepted.
  verifiedAt: timestamp("verified_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

// One-time "choose your password" links, printed by `npm run console:owner`. Only the hash is
// stored; each works once and expires.
export const platformTokens = pgTable("platform_tokens", {
  id: uuid("id").primaryKey().defaultRandom(),
  ownerId: uuid("owner_id")
    .notNull()
    .references(() => platformOwners.id, { onDelete: "cascade" }),
  tokenHash: text("token_hash").notNull().unique(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  usedAt: timestamp("used_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

// Every owner action: who, when, what, which school, old and new value. Append-only (no update
// or delete in the code). Figma P05 will show it; the rows start with the first console slice.
export const platformAudit = pgTable(
  "platform_audit",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    // Null when nobody was signed in (a wrong password for an unknown email is not recorded).
    ownerId: uuid("owner_id").references(() => platformOwners.id, { onDelete: "set null" }),
    // Name at the time, so the log still reads correctly if the owner is renamed.
    ownerName: text("owner_name").notNull(),
    // Machine name, e.g. "school.added". Listed in src/features/platform/audit.ts.
    action: text("action").notNull(),
    summary: text("summary").notNull(),
    schoolId: uuid("school_id").references(() => schools.id, { onDelete: "no action" }),
    // The school's name at the time.
    schoolName: text("school_name"),
    oldValue: jsonb("old_value"),
    newValue: jsonb("new_value"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("platform_audit_created_idx").on(table.createdAt)],
);

// A school's licence (Figma P01.2). Central data: the school never sees it. Amounts are whole
// naira, entered by the owner (no prices are fixed in the code). Renewals and reminders: S24.
export const platformLicences = pgTable("platform_licences", {
  id: uuid("id").primaryKey().defaultRandom(),
  schoolId: uuid("school_id")
    .notNull()
    .unique()
    .references(() => schools.id, { onDelete: "cascade" }),
  // one_time: one licence fee, year one included, then annual maintenance · annual: a fee each year
  kind: text("kind").$type<"one_time" | "annual">().notNull(),
  startsOn: date("starts_on").notNull(),
  yearOneEndsOn: date("year_one_ends_on").notNull(),
  licenceFee: integer("licence_fee").notNull().default(0),
  maintenanceFee: integer("maintenance_fee").notNull().default(0),
  // "Pupils expected" from Add school step 1, for sizing the licence.
  pupilsExpected: integer("pupils_expected").notNull().default(0),
  paidOn: date("paid_on"),
  // S24 (Figma P02): the next renewal date. Starts at the end of year one; Record payment moves
  // it on a year. renewalReminderFor is the renewal date the 60-day reminder was sent for.
  renewsOn: date("renews_on", { mode: "string" }),
  renewalReminderFor: date("renewal_reminder_for", { mode: "string" }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

// S24 licence invoices (Figma P02 "Send invoice", "Invoices"). The amount is typed by the owner.
export const platformLicenceInvoices = pgTable("platform_licence_invoices", {
  id: uuid("id").primaryKey().defaultRandom(),
  schoolId: uuid("school_id")
    .notNull()
    .references(() => schools.id, { onDelete: "cascade" }),
  // LIC-2026-0001
  number: text("number").notNull().unique(),
  periodFrom: date("period_from", { mode: "string" }).notNull(),
  periodTo: date("period_to", { mode: "string" }).notNull(),
  amount: integer("amount").notNull(),
  sentTo: text("sent_to").notNull().default(""),
  sentAt: timestamp("sent_at", { withTimezone: true }),
  paidOn: date("paid_on", { mode: "string" }),
  createdBy: text("created_by").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

// S24 backups and restore drills, reported by the backup workflow (POST /jobs/backup-report).
export const platformBackupRuns = pgTable(
  "platform_backup_runs",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    // hourly · nightly · drill
    kind: text("kind").notNull(),
    ok: boolean("ok").notNull(),
    detail: text("detail").notNull().default(""),
    finishedAt: timestamp("finished_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("platform_backup_runs_finished_idx").on(table.finishedAt)],
);

// S24 release log kept by hand (owner's choice: the app cannot deploy itself). staged → live →
// previous; Roll back makes the previous version live again.
export type ReleaseStatus = "staged" | "live" | "previous";
export const platformReleases = pgTable("platform_releases", {
  id: uuid("id").primaryKey().defaultRandom(),
  version: text("version").notNull().unique(),
  notes: text("notes").notNull().default(""),
  status: text("status").$type<ReleaseStatus>().notNull().default("staged"),
  // Release steps ticked before going live (keys from features/platform/releases.ts).
  steps: text("steps").array().notNull().default([]),
  wentLiveAt: timestamp("went_live_at", { withTimezone: true }),
  createdBy: text("created_by").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

// S24 hosting bills, entered by hand; a reminder 7 days before each is due.
export const platformHostingBills = pgTable("platform_hosting_bills", {
  id: uuid("id").primaryKey().defaultRandom(),
  provider: text("provider").notNull(),
  amount: integer("amount").notNull(),
  dueOn: date("due_on", { mode: "string" }).notNull(),
  paidOn: date("paid_on", { mode: "string" }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

// S24 alert settings and the hosting card: one row (id = 1).
export const platformSettings = pgTable("platform_settings", {
  id: integer("id").primaryKey().default(1),
  // Extra addresses for platform alerts, besides ALERT_EMAIL; comma separated.
  alertEmails: text("alert_emails").notNull().default(""),
  alertBackups: boolean("alert_backups").notNull().default(true),
  alertRenewals: boolean("alert_renewals").notNull().default(true),
  alertHosting: boolean("alert_hosting").notNull().default(true),
  // "Visa ending 4821", and the month it expires ("2027-03").
  cardLabel: text("card_label").notNull().default(""),
  cardExpires: text("card_expires").notNull().default(""),
  // Printed on licence invoices: where schools pay ("GTBank · 0123456789 · Edupilot Ltd").
  invoiceBankDetails: text("invoice_bank_details").notNull().default(""),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

// S24 alerts sent, so each is sent once: kind + key (a backup run id, a bill id and due date…).
export const platformAlerts = pgTable(
  "platform_alerts",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    kind: text("kind").notNull(),
    key: text("key").notNull(),
    message: text("message").notNull(),
    sentAt: timestamp("sent_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [unique("platform_alerts_kind_key_unique").on(table.kind, table.key), index("platform_alerts_sent_idx").on(table.sentAt)],
);

const bytea = customType<{ data: Buffer }>({ dataType: () => "bytea" });

// S25 school data exports (Figma P06 "Export requests"). The workbook is made by the tick (status
// preparing → ready) and kept 7 days; a final export for an erasure is kept until the erasure.
// Deleted with the school (cascade).
export type ExportScope = "full" | "pupils" | "results";
export type ExportStatus = "preparing" | "ready" | "failed";
export const platformExports = pgTable(
  "platform_exports",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    schoolId: uuid("school_id")
      .notNull()
      .references(() => schools.id, { onDelete: "cascade" }),
    scope: text("scope").$type<ExportScope>().notNull(),
    status: text("status").$type<ExportStatus>().notNull().default("preparing"),
    // The erasure's step 2: kept until the erasure, whatever its age.
    isFinal: boolean("is_final").notNull().default(false),
    requestedBy: uuid("requested_by").references(() => platformOwners.id, { onDelete: "set null" }),
    requestedByName: text("requested_by_name").notNull(),
    requestedAt: timestamp("requested_at", { withTimezone: true }).notNull().defaultNow(),
    readyAt: timestamp("ready_at", { withTimezone: true }),
    expiresAt: timestamp("expires_at", { withTimezone: true }),
    fileName: text("file_name"),
    file: bytea("file"),
    sizeBytes: integer("size_bytes"),
    rowCount: integer("row_count"),
    error: text("error"),
    downloadedAt: timestamp("downloaded_at", { withTimezone: true }),
  },
  (table) => [index("platform_exports_school_idx").on(table.schoolId), index("platform_exports_status_idx").on(table.status)],
);

// S25 erasure requests (Figma P06 "Erasure requests", P06.m): 1 written request (the Director's
// letter, uploaded by the owner) · 2 final export · 3 hold period (14 days) · 4 erase and certify.
// After the erasure only the fact stays: school name, dates, certificate; the letter is removed.
export type ErasureStatus = "hold" | "cancelled" | "erased";
export const platformErasures = pgTable("platform_erasures", {
  id: uuid("id").primaryKey().defaultRandom(),
  // Null once the school is erased.
  schoolId: uuid("school_id").references(() => schools.id, { onDelete: "set null" }),
  schoolName: text("school_name").notNull(),
  signedBy: text("signed_by").notNull(),
  signedOn: date("signed_on", { mode: "string" }).notNull(),
  letter: bytea("letter"),
  letterType: text("letter_type"),
  letterName: text("letter_name"),
  recordedBy: text("recorded_by").notNull(),
  recordedAt: timestamp("recorded_at", { withTimezone: true }).notNull().defaultNow(),
  holdEndsOn: date("hold_ends_on", { mode: "string" }).notNull(),
  exportId: uuid("export_id").references(() => platformExports.id, { onDelete: "set null" }),
  status: text("status").$type<ErasureStatus>().notNull().default("hold"),
  cancelledAt: timestamp("cancelled_at", { withTimezone: true }),
  cancelledBy: text("cancelled_by"),
  cancelReason: text("cancel_reason"),
  finalExportReadyAt: timestamp("final_export_ready_at", { withTimezone: true }),
  finalExportDownloadedAt: timestamp("final_export_downloaded_at", { withTimezone: true }),
  erasedAt: timestamp("erased_at", { withTimezone: true }),
  erasedBy: text("erased_by"),
  certificateNumber: text("certificate_number").unique(),
  backupsClearOn: date("backups_clear_on", { mode: "string" }),
  rowsDeleted: integer("rows_deleted"),
});

export type PlatformOwner = typeof platformOwners.$inferSelect;
export type PlatformAuditEntry = typeof platformAudit.$inferSelect;
export type PlatformLicence = typeof platformLicences.$inferSelect;
export type PlatformRelease = typeof platformReleases.$inferSelect;
export type PlatformExport = typeof platformExports.$inferSelect;
export type PlatformErasure = typeof platformErasures.$inferSelect;

// S26. A school's previous web address, forwarding to the current one for 90 days after the
// Owner changes it. No other school can take it meanwhile. Central (no grant to the app role).
export const platformOldAddresses = pgTable("platform_old_addresses", {
  slug: text("slug").primaryKey(),
  schoolId: uuid("school_id")
    .notNull()
    .references(() => schools.id, { onDelete: "cascade" }),
  changedAt: timestamp("changed_at", { withTimezone: true }).notNull().defaultNow(),
  forwardsUntil: timestamp("forwards_until", { withTimezone: true }).notNull(),
});
